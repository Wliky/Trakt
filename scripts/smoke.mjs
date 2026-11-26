#!/usr/bin/env node
/** Verify the deployed Worker and exact local assets, not just HTTP status codes. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import { APP_VERSION } from '../lib/version.js';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
export async function smoke(appUrl) {
  const base = new URL(appUrl);
  assert.ok(['http:', 'https:'].includes(base.protocol), 'APP_URL must use HTTP(S)');
  const fetchFresh = (pathname) => {
    const url = new URL(pathname, base);
    url.searchParams.set('_release', `${APP_VERSION}-${Date.now()}`);
    return fetch(url, { redirect: 'manual', cache: 'no-store', signal: AbortSignal.timeout(20_000) });
  };
  const health = await fetchFresh('/api/health');
  assert.equal(health.status, 200, '/api/health');
  assert.equal((await health.json()).version, APP_VERSION, 'Deployed Worker version');
  assert.equal((await fetchFresh('/api/backup')).status, 401, 'Protected backup endpoint');
  for (const name of ['index.html', 'app.js', 'ui.js', 'backup.js', 'i18n.js', 'tokens.css', 'styles.css', 'favicon.svg']) {
    const response = await fetchFresh(name === 'index.html' ? '/' : `/${name}`);
    assert.equal(response.status, 200, name);
    const deployed = new Uint8Array(await response.arrayBuffer());
    const local = await readFile(new URL(`../public/${name}`, import.meta.url));
    assert.equal(hash(deployed), hash(local), `Deployed asset differs: ${name}`);
  }
  return { version: APP_VERSION, assets: 8 };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const base = process.argv[2] || process.env.APP_URL;
  assert.ok(base, 'Set APP_URL or pass the deployment URL');
  let error;
  for (let attempt = 0; attempt < 6; attempt++) {
    try { const result = await smoke(base); console.log(`✓ Worker ${result.version}; ${result.assets} exact assets; authentication boundary`); error = null; break; }
    catch (failure) { error = failure; if (attempt < 5) await new Promise((resolve) => setTimeout(resolve, 3000)); }
  }
  if (error) throw error;
}
