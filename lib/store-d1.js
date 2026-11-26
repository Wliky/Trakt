/**
 * 存储实现（Cloudflare D1）
 *
 * 表结构见 schema.sql：
 *   kv(key TEXT PRIMARY KEY, value TEXT NOT NULL, exp INTEGER)
 *
 * 接口与 lib/store-node.js 的 FileStore 一致：
 *   get(key) / set(key, value, ttlSec) / delete(key)
 */

export class D1Store {
  constructor(db) {
    this.db = db;
  }

  async get(key) {
    if (!this.db) return null;
    const row = await this.db.prepare('SELECT value, exp FROM kv WHERE key = ?').bind(key).first();
    if (!row) return null;
    if (row.exp && Number(row.exp) <= Date.now()) return null;
    try {
      return JSON.parse(row.value);
    } catch {
      return null;
    }
  }

  async set(key, value, ttlSec) {
    const exp = ttlSec ? Date.now() + ttlSec * 1000 : null;
    await this.db
      .prepare(
        'INSERT INTO kv (key, value, exp) VALUES (?, ?, ?) ' +
          'ON CONFLICT(key) DO UPDATE SET value = excluded.value, exp = excluded.exp'
      )
      .bind(key, JSON.stringify(value), exp)
      .run();
  }

  async delete(key) {
    await this.db.prepare('DELETE FROM kv WHERE key = ?').bind(key).run();
  }

  async setIfAbsent(key, value, ttlSec) {
    const now = Date.now();
    const result = await this.db.prepare(
      'INSERT INTO kv (key, value, exp) VALUES (?, ?, ?) ' +
      'ON CONFLICT(key) DO UPDATE SET value = excluded.value, exp = excluded.exp ' +
      'WHERE kv.exp IS NOT NULL AND kv.exp <= ?'
    ).bind(key, JSON.stringify(value), ttlSec ? now + ttlSec * 1000 : null, now).run();
    return Number(result.meta?.changes || 0) === 1;
  }

  async deleteIfValue(key, value) {
    const result = await this.db.prepare('DELETE FROM kv WHERE key = ? AND value = ?')
      .bind(key, JSON.stringify(value)).run();
    return Number(result.meta?.changes || 0) === 1;
  }

  async getMany(keys) {
    const found = new Map();
    for (let i = 0; i < keys.length; i += 100) {
      const part = keys.slice(i, i + 100);
      const result = await this.db.prepare(`SELECT key, value, exp FROM kv WHERE key IN (${part.map(() => '?').join(',')})`)
        .bind(...part).all();
      for (const row of result.results || []) {
        if (row.exp && Number(row.exp) <= Date.now()) continue;
        try { found.set(row.key, JSON.parse(row.value)); } catch { /* Corrupt pages fail closed at assembly. */ }
      }
    }
    return keys.map((key) => found.get(key) ?? null);
  }

  async deleteMany(keys) {
    let removed = 0;
    for (let i = 0; i < keys.length; i += 100) {
      const part = keys.slice(i, i + 100);
      const result = await this.db.prepare(`DELETE FROM kv WHERE key IN (${part.map(() => '?').join(',')})`)
        .bind(...part).run();
      removed += Number(result.meta?.changes || 0);
    }
    return removed;
  }

  async sweepExpired(now = Date.now(), limit = 200) {
    const cap = Number.isFinite(limit) ? Math.max(1, Math.min(1000, Math.trunc(limit))) : 200;
    const result = await this.db.prepare(
      'DELETE FROM kv WHERE key IN (SELECT key FROM kv WHERE exp IS NOT NULL AND exp <= ? LIMIT ?)'
    ).bind(now, cap).run();
    return Number(result.meta?.changes || 0);
  }
}
