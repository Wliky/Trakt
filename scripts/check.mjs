#!/usr/bin/env node
/** Always available release checks, including when the private tests/ tree is absent. */
import assert from 'node:assert/strict';
import { readdir, readFile, mkdtemp, rm } from 'node:fs/promises';
import { spawnSync } from 'node:child_process';
import path from 'node:path';
import os from 'node:os';
import { fileURLToPath } from 'node:url';
import { FileStore } from '../lib/store-node.js';
import { APP_VERSION } from '../lib/version.js';
import { backupDue } from '../lib/schedule.js';
import { readTextLimited } from '../lib/http.js';
import { advanceBackupJob, discardBackupJob } from '../lib/backup-job.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
let scripts = 0;
for (const dir of ['', 'lib', 'public', 'scripts']) {
  for (const entry of await readdir(path.join(root, dir), { withFileTypes: true })) {
    if (!entry.isFile() || !/\.(?:mjs|js)$/.test(entry.name)) continue;
    const file = path.join(dir, entry.name);
    const result = spawnSync(process.execPath, ['--check', file], { cwd: root, stdio: 'inherit' });
    assert.equal(result.status, 0, `Syntax: ${file}`);
    scripts++;
  }
}
const pkg = JSON.parse(await readFile(path.join(root, 'package.json'), 'utf8'));
assert.equal(pkg.version, APP_VERSION, 'Node/Worker versions must match');
const index = await readFile(path.join(root, 'public/index.html'), 'utf8');
const app = await readFile(path.join(root, 'public/app.js'), 'utf8');
const build = app.match(/__TM_VERSION__\s*=\s*'(\d{12})'/)?.[1];
assert.ok(build, 'Frontend version must be yyyyMMddHHmm');
const versions = [...index.matchAll(/\?v=(\d{12})/g)].map((match) => match[1]);
assert.equal(versions.length, 4, 'Four versioned entry assets');
assert.ok(versions.every((version) => version === build), 'Asset versions must match');
const css = await readFile(path.join(root, 'public/styles.css'), 'utf8');
assert.ok(!/font-weight:\s*\d|font-size:\s*\d+px|line-height:\s*[\d.]+\s*[;}]/.test(css), 'Typography must use design tokens');

// These checks run in CI too; they are independent of upstream credentials/network.
const dir = await mkdtemp(path.join(os.tmpdir(), 'trakt-check-'));
try {
  const store = new FileStore(dir);
  const locks = await Promise.all([store.setIfAbsent('lock', 'one', 60), store.setIfAbsent('lock', 'two', 60)]);
  assert.equal(locks.filter(Boolean).length, 1, 'Atomic claims');
  assert.equal(await store.deleteIfValue('lock', 'wrong'), false, 'Owner checked release');
  assert.equal(backupDue({ frequency: 'daily', hour: 23, minute: 30, tz: 480, lastRunAt: Date.parse('2026-11-26T16:00:00Z') }, Date.parse('2026-11-27T16:00:00Z')), true, 'Midnight catch-up');
  await assert.rejects(readTextLimited(new Response('中文'), 2), { status: 413 });
  const read = async () => ({ ok: true, data: [], pagination: { pageCount: 1 } });
  let step;
  for (let i = 0; i < 8; i++) {
    step = await advanceBackupJob(store, { username: 'release-check' }, 'check', { read, language: 'zh-CN', pageBudget: 3 });
    if (!step.pending) break;
  }
  assert.equal(step.payload?.format, 'trakt-backup', 'Resumable backup');
  await discardBackupJob(store, step.job);
} finally { await rm(dir, { recursive: true, force: true }); }

if (process.argv.includes('--require-tests')) {
  const files = (await readdir(path.join(root, 'tests'))).filter((name) => name.endsWith('.test.mjs'));
  assert.ok(files.length, 'Release requires local regression tests');
  const result = spawnSync(process.execPath, ['--test', ...files.map((name) => path.join('tests', name))], { cwd: root, stdio: 'inherit' });
  assert.equal(result.status, 0, 'Regression tests');
}
console.log(`✓ ${scripts} scripts, synchronized versions (${APP_VERSION} / ${build}), design tokens and reliability smoke checks`);
