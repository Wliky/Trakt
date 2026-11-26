/**
 * 存储实现（Node 版）：本地 JSON 文件，单进程安全，写入走原子 rename。
 * 接口与 lib/store-d1.js 的 D1Store 一致。
 */

import fs from 'node:fs/promises';
import path from 'node:path';

export class FileStore {
  constructor(dir) {
    this.dir = dir;
    this.file = path.join(dir, 'db.json');
    this.cache = null;
    this.loading = null;
    this.queue = Promise.resolve();
  }

  async #load() {
    if (this.cache) return this.cache;
    if (!this.loading) {
      this.loading = fs.readFile(this.file, 'utf8').then((raw) => {
        let data;
        try { data = JSON.parse(raw); }
        catch { throw new Error('存储文件格式无效，已保留原文件'); }
        if (!data || typeof data !== 'object' || Array.isArray(data)) throw new Error('存储文件格式无效');
        return (this.cache = data);
      }).catch((error) => {
        if (error.code !== 'ENOENT') throw error;
        return (this.cache = {});
      }).finally(() => { this.loading = null; });
    }
    return this.loading;
  }

  async #mutate(change) {
    // 只在落盘成功后发布新快照；一次失败只拒绝当次调用，不污染后续队列。
    const task = this.queue.then(async () => {
      const next = { ...(await this.#load()) };
      const result = change(next);
      if (!result.changed) return result.value;
      await fs.mkdir(this.dir, { recursive: true });
      const tmp = `${this.file}.${process.pid}.tmp`;
      try {
        await fs.writeFile(tmp, JSON.stringify(next, null, 2), { encoding: 'utf8', mode: 0o600 });
        await fs.rename(tmp, this.file);
      } finally {
        await fs.rm(tmp, { force: true }).catch(() => {});
      }
      this.cache = next;
      return result.value;
    });
    this.queue = task.then(() => undefined, () => undefined);
    return task;
  }

  async get(key) {
    const db = await this.#load();
    const rec = db[key];
    if (!rec) return null;
    if (rec.exp && rec.exp <= Date.now()) return null;
    return structuredClone(rec.v);
  }

  async set(key, value, ttlSec) {
    const snapshot = structuredClone(value);
    return this.#mutate((db) => {
      db[key] = ttlSec ? { v: snapshot, exp: Date.now() + ttlSec * 1000 } : { v: snapshot };
      return { changed: true };
    });
  }

  async delete(key) {
    return this.#mutate((db) => {
      if (!(key in db)) return { changed: false };
      delete db[key];
      return { changed: true };
    });
  }

  async setIfAbsent(key, value, ttlSec) {
    const snapshot = structuredClone(value);
    return this.#mutate((db) => {
      const prev = db[key];
      if (prev && (!prev.exp || prev.exp > Date.now())) return { changed: false, value: false };
      db[key] = ttlSec ? { v: snapshot, exp: Date.now() + ttlSec * 1000 } : { v: snapshot };
      return { changed: true, value: true };
    });
  }

  async deleteIfValue(key, value) {
    const expected = JSON.stringify(value);
    return this.#mutate((db) => {
      if (!db[key] || JSON.stringify(db[key].v) !== expected) return { changed: false, value: false };
      delete db[key];
      return { changed: true, value: true };
    });
  }

  async getMany(keys) {
    const db = await this.#load();
    const now = Date.now();
    return keys.map((key) => {
      const rec = db[key];
      return rec && (!rec.exp || rec.exp > now) ? structuredClone(rec.v) : null;
    });
  }

  async deleteMany(keys) {
    return this.#mutate((db) => {
      let removed = 0;
      for (const key of keys) if (Object.hasOwn(db, key)) { delete db[key]; removed++; }
      return { changed: removed > 0, value: removed };
    });
  }

  async sweepExpired(now = Date.now(), limit = 200) {
    return this.#mutate((db) => {
      const cap = Number.isFinite(limit) ? Math.max(1, Math.min(1000, Math.trunc(limit))) : 200;
      const keys = Object.keys(db).filter((key) => db[key]?.exp && db[key].exp <= now).slice(0, cap);
      for (const key of keys) delete db[key];
      return { changed: keys.length > 0, value: keys.length };
    });
  }
}
