/** Durable, bounded collection steps; no credentials are stored in the job or its pages. */
export const BACKUP_JOB_KEY = 'dav:job';
const TTL = 7 * 86400;
const MAX_PAGES = 50;
const MAX_BYTES = 20 * 1024 * 1024;
const types = ['movies', 'shows', 'episodes', 'seasons'];
const sections = () => [
  { key: 'history', path: '/sync/history' },
  ...types.map((type) => ({ key: `ratings.${type}`, path: `/users/me/ratings/${type}` })),
  { key: 'watchlist', path: '/sync/watchlist' },
  { key: 'favorites', path: '/users/me/favorites' },
  { key: 'lists', path: '/users/me/lists', maxPages: 1 },
];

export function backupCounts(data) {
  return {
    history: data.history.length,
    ratings: types.reduce((sum, type) => sum + data.ratings[type].length, 0),
    watchlist: data.watchlist.length,
    favorites: data.favorites.length,
    lists: data.lists.length,
    listItems: data.lists.reduce((sum, list) => sum + list.items.length, 0),
  };
}

export function makeBackup(account, language, data, createdAt = new Date().toISOString()) {
  return {
    format: 'trakt-backup', version: 1, createdAt, app: 'Trakt',
    user: { username: account.username || '', name: account.name || '' },
    settings: { displayLanguage: language }, data, counts: backupCounts(data),
    truncated: { history: false, ratings: false, watchlist: false, favorites: false, lists: false, listItems: false, budget: false },
    warnings: [],
  };
}

export async function discardBackupJob(store, job) {
  if (job?.pages?.length) await store.deleteMany(job.pages.map((page) => page.key));
  await store.delete(BACKUP_JOB_KEY);
}

/** Caller holds the shared DAV lock. A page and its cursor are saved before reading another. */
export async function advanceBackupJob(store, account, configStamp, { read, language, now = Date.now(), pageBudget = 8 } = {}) {
  let job = await store.get(BACKUP_JOB_KEY);
  if (job && (job.owner !== account.username || job.configStamp !== configStamp)) {
    await discardBackupJob(store, job);
    job = null;
  }
  if (!job) {
    job = { id: crypto.randomUUID(), owner: account.username, configStamp,
      createdAt: new Date(now).toISOString(), tasks: sections(), index: 0, page: 1, pages: [], bytes: 0, listItems: 0, failures: 0 };
    await store.set(BACKUP_JOB_KEY, job, TTL);
  }
  if (job.retryAt > now) return { pending: true, retryAt: job.retryAt, pages: job.pages.length };
  const started = Date.now();
  try {
    for (let used = 0; job.index < job.tasks.length && used < pageBudget && Date.now() - started < 90_000; used++) {
      const task = job.tasks[job.index];
      const query = { limit: 100, page: job.page, _: now };
      if (task.key === 'history') query.end_at = job.createdAt;
      const result = await read(task.path, query);
      if (!result.ok) throw new Error(result.message || '读取备份数据失败');
      if (!Array.isArray(result.data)) throw new Error('上游备份数据不是数组');
      const pageCount = Math.max(1, Number(result.pagination?.pageCount) || 1);
      if (job.page > pageCount || (!result.data.length && (pageCount > job.page || Number(result.pagination?.itemCount) > 0))) {
        throw new Error('上游分页发生变化，将重试当前页以避免缺失数据');
      }
      if (pageCount > (task.maxPages || MAX_PAGES) || Number(result.pagination?.itemCount) > (task.maxPages || MAX_PAGES) * 100) {
        const error = new Error('数据超过备份范围上限，未上传不完整快照');
        error.terminal = true;
        throw error;
      }
      if (result.data.length > 100) throw new Error('上游分页大小异常');
      const size = new TextEncoder().encode(JSON.stringify(result.data)).byteLength;
      if (job.bytes + size > MAX_BYTES || size > 1024 * 1024) {
        const error = new Error('备份内容超过 20 MB 上限，未覆盖远端备份');
        error.terminal = true;
        throw error;
      }
      if (job.pages.length >= 1000) throw Object.assign(new Error('备份分页超过 1000 个分段，未上传不完整快照'), { terminal: true });
      const next = structuredClone(job);
      if (task.key.startsWith('list:')) {
        if (job.listItems + result.data.length > 50_000) throw Object.assign(new Error('列表条目超过 50000 条上限，未上传不完整快照'), { terminal: true });
        next.listItems += result.data.length;
      }
      if (task.key === 'lists') {
        for (const list of result.data) {
          const id = Number(list?.ids?.trakt || list?.id);
          if (!Number.isSafeInteger(id) || id <= 0) throw new Error('列表缺少有效标识，无法生成完整备份');
          next.tasks.push({ key: `list:${id}`, path: `/users/me/lists/${id}/items` });
        }
      }
      const key = `dav:part:${job.id}:${job.index}:${job.page}`;
      await store.set(key, result.data, TTL);
      next.pages.push({ key, section: task.key });
      next.bytes += size;
      if (job.page >= pageCount || result.data.length === 0) { next.index++; next.page = 1; }
      else next.page++;
      next.failures = 0;
      next.retryAt = 0;
      await store.set(BACKUP_JOB_KEY, next, TTL);
      job = next;
    }
    if (job.index < job.tasks.length) return { pending: true, pages: job.pages.length };
    // Assembly/upload gets a fresh Worker invocation and its own request budget.
    if (pageBudget <= 8 && !job.ready) {
      job.ready = true;
      await store.set(BACKUP_JOB_KEY, job, TTL);
      return { pending: true, pages: job.pages.length };
    }
    const values = await store.getMany(job.pages.map((page) => page.key));
    const data = { history: [], ratings: Object.fromEntries(types.map((type) => [type, []])), watchlist: [], favorites: [], lists: [] };
    const items = new Map();
    for (let i = 0; i < job.pages.length; i++) {
      const rows = values[i];
      if (!Array.isArray(rows)) throw Object.assign(new Error('分段备份已过期或缺失，未上传不完整快照'), { terminal: true });
      const key = job.pages[i].section;
      if (key.startsWith('ratings.')) data.ratings[key.slice(8)].push(...rows);
      else if (key.startsWith('list:')) items.set(key.slice(5), [...(items.get(key.slice(5)) || []), ...rows]);
      else data[key].push(...rows);
    }
    data.lists = data.lists.map((list) => ({ ...list, items: items.get(String(list.ids?.trakt || list.id)) || [], itemsTruncated: false }));
    return { payload: makeBackup(account, language, data, job.createdAt), job };
  } catch (error) {
    job.failures++;
    job.retryAt = now + Math.min(15, job.failures * 5) * 60000;
    await store.set(BACKUP_JOB_KEY, job, TTL);
    return { ok: false, pending: !error.terminal && job.failures < 3, retryAt: job.retryAt,
      message: String(error.message || error), pages: job.pages.length, job };
  }
}
