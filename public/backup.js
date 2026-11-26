/** Browser collection shared by the manual backup flow; API calls remain same-origin. */
export async function pullBackupPages(api, path, { onProgress = () => {}, maxPages = 50, query = {} } = {}) {
  const load = async (page) => {
    const result = await api(path, { query: { ...query, limit: 100, page, _: Date.now() } });
    const pageCount = Math.max(1, Number(result.pagination?.pageCount) || 1);
    if (!Array.isArray(result.data) || result.data.length > 100 || page > pageCount
      || (!result.data.length && (pageCount > page || Number(result.pagination?.itemCount) > 0))) {
      throw new Error('备份数据格式无效');
    }
    return result;
  };
  const first = await load(1);
  if (!Array.isArray(first.data)) throw new Error('备份数据格式无效');
  const rows = first.data.slice();
  const pageCount = Math.max(1, Number(first.pagination?.pageCount) || 1);
  const total = Math.min(pageCount, maxPages);
  let truncated = pageCount > maxPages || Number(first.pagination?.itemCount) > maxPages * 100;
  onProgress(1, total);
  for (let page = 2; page <= total; page += 3) {
    const pages = Array.from({ length: Math.min(3, total - page + 1) }, (_, i) => page + i);
    const got = await Promise.all(pages.map(load));
    for (const result of got) {
      if (!Array.isArray(result.data)) throw new Error('备份数据格式无效');
      if (!result.data.length) truncated = true;
      rows.push(...result.data);
    }
    onProgress(page + pages.length - 1, total);
  }
  return { rows, truncated: truncated || Number(first.pagination?.itemCount) > rows.length };
}

export async function needsChunkedBackup(api) {
  try {
    const [history, lists] = await Promise.all([
      api('/sync/history', { query: { limit: 1, page: 1 } }),
      api('/users/me/lists', { query: { limit: 1, page: 1 } }),
    ]);
    return Math.ceil(Number(history.pagination?.itemCount || 0) / 100) + 11
      + Math.min(Number(lists.pagination?.itemCount || 0), 100) * 2 > 28;
  } catch { return false; }
}

export async function buildBrowserBackup({ api, user = {}, language = 'zh-CN', onProgress = () => {} }) {
  const createdAt = new Date().toISOString();
  const pull = (path, label, options = {}) => pullBackupPages(api, path, { ...options,
    onProgress: (done, total) => onProgress(label, done, total) });
  const history = await pull('/sync/history', '观看历史', { query: { end_at: createdAt } });
  const ratings = {};
  let ratingsTruncated = false;
  for (const type of ['movies', 'shows', 'episodes', 'seasons']) {
    const result = await pull(`/users/me/ratings/${type}`, '评分');
    ratings[type] = result.rows;
    ratingsTruncated ||= result.truncated;
  }
  const watchlist = await pull('/sync/watchlist', '待看');
  const favorites = await pull('/users/me/favorites', '收藏');
  const listsResult = await pull('/users/me/lists', '自定义列表', { maxPages: 1 });
  const lists = [];
  for (const list of listsResult.rows.slice(0, 100)) {
    const id = Number(list?.ids?.trakt || list?.id);
    if (!Number.isSafeInteger(id) || id <= 0) throw new Error('列表缺少有效标识，无法生成完整备份');
    const items = await pull(`/users/me/lists/${id}/items`, '列表条目');
    lists.push({ ...list, items: items.rows, itemsTruncated: items.truncated });
  }
  const data = { history: history.rows, ratings, watchlist: watchlist.rows, favorites: favorites.rows, lists };
  const truncated = { history: history.truncated, ratings: ratingsTruncated, watchlist: watchlist.truncated,
    favorites: favorites.truncated, lists: listsResult.truncated, listItems: lists.some((list) => list.itemsTruncated), budget: false };
  if (Object.values(truncated).some(Boolean)) throw new Error('数据超过备份范围上限，未上传不完整快照');
  return {
    format: 'trakt-backup', version: 1, createdAt, app: 'Trakt',
    user: { username: user.username || '', name: user.name || '' },
    settings: { displayLanguage: language }, data,
    counts: { history: data.history.length, ratings: Object.values(ratings).reduce((sum, rows) => sum + rows.length, 0),
      watchlist: data.watchlist.length, favorites: data.favorites.length, lists: lists.length,
      listItems: lists.reduce((sum, list) => sum + list.items.length, 0) },
    truncated, warnings: [],
  };
}
