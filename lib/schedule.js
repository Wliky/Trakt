/** Shared minute-based backup schedule. Dates are computed in the configured fixed offset. */
const DAY = 86400_000;
const parts = (now, tz) => {
  const d = new Date(now + tz * 60000);
  return { y: d.getUTCFullYear(), m: d.getUTCMonth(), d: d.getUTCDate(), dow: d.getUTCDay() };
};
const lastDay = (y, m) => new Date(Date.UTC(y, m + 1, 0)).getUTCDate();
const timeOf = (conf) => (conf.hour ?? 3) * 3600_000 + (conf.minute ?? 0) * 60000;

export function latestBackupAt(conf, now = Date.now()) {
  const tz = Number(conf.tz) || 0;
  const p = parts(now, tz);
  const day = Date.UTC(p.y, p.m, p.d) - tz * 60000;
  const time = timeOf(conf);
  if (conf.frequency === 'monthly') {
    const wanted = Math.max(1, Math.min(31, Number(conf.day) || 1));
    let at = Date.UTC(p.y, p.m, Math.min(wanted, lastDay(p.y, p.m))) + time - tz * 60000;
    if (at > now) at = Date.UTC(p.y, p.m - 1, Math.min(wanted, lastDay(p.y, p.m - 1))) + time - tz * 60000;
    return at;
  }
  if (conf.frequency === 'weekly') {
    let at = day - ((p.dow - (conf.weekday ?? 1) + 7) % 7) * DAY + time;
    if (at > now) at -= 7 * DAY;
    return at;
  }
  const at = day + time;
  return at > now ? at - DAY : at;
}

export function backupDue(conf, now = Date.now()) {
  const due = latestBackupAt(conf, now);
  const last = Number(conf.lastRunAt) || 0;
  const start = Number(conf.scheduleStartedAt || conf.savedAt) || 0;
  if (last || start) return due > Math.max(last, start);
  // Legacy configurations without a baseline start in the current calendar period.
  const p = parts(now, Number(conf.tz) || 0);
  const periodStart = Date.UTC(p.y, p.m, conf.frequency === 'monthly' ? 1 : p.d) - (Number(conf.tz) || 0) * 60000
    - (conf.frequency === 'weekly' ? ((p.dow + 6) % 7) * DAY : 0);
  return due >= periodStart;
}

export function nextBackupAt(conf, now = Date.now()) {
  if (backupDue(conf, now)) return Math.floor(now / 60000) * 60000 + 60000;
  const tz = Number(conf.tz) || 0;
  const p = parts(now, tz);
  const time = timeOf(conf);
  if (conf.frequency === 'monthly') {
    const day = Math.max(1, Math.min(31, Number(conf.day) || 1));
    for (let add = 0; add < 2; add++) {
      const at = Date.UTC(p.y, p.m + add, Math.min(day, lastDay(p.y, p.m + add))) + time - tz * 60000;
      if (at > now) return at;
    }
  }
  const span = conf.frequency === 'weekly' ? 7 : 1;
  for (let add = 0; add <= span; add++) {
    const d = new Date(Date.UTC(p.y, p.m, p.d + add));
    if (span === 7 && d.getUTCDay() !== (conf.weekday ?? 1)) continue;
    const at = d.getTime() + time - tz * 60000;
    if (at > now) return at;
  }
  throw new Error('无法计算下一次备份时间');
}
