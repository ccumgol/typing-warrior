// 주간 요약: 오늘까지 7일 동안 얼마나 연습했는지 한 덩어리로 모읍니다 (주간 요약 카드와 기록 화면이 씁니다).
// 날짜별 합계(core/practice-days.js)에서 가져오므로 기록 200개 상한에 걸리지 않습니다.
import { dayKey } from './practice-days.js';

export const WEEK_DAYS = 7;

/** The 7 day keys ending today, oldest first. */
export function weekKeys(now = Date.now()) {
  const keys = [];
  for (let back = WEEK_DAYS - 1; back >= 0; back -= 1) {
    const date = new Date(now);
    date.setDate(date.getDate() - back);
    keys.push(dayKey(date));
  }
  return keys;
}

// Modes whose score is a typing speed (타수). The others save game points, a level or a percentage as their score.
const SPEED_MODES = /^(jamo|words|sentences|longtext)-|^puzzle$/;

const isSpeed = (record) => SPEED_MODES.test(record.mode) && Number.isFinite(record.score);

/** Highest typing speed of a record list inside the window, with the mode it was set in. */
function bestIn(records, from) {
  return records
    .filter((r) => Number.isFinite(r.at) && r.at >= from && isSpeed(r))
    .reduce((best, r) => (r.score > best.score ? { score: r.score, mode: r.mode, label: r.label } : best), { score: 0, mode: null, label: null });
}

/** The mode practised most often in the window, by the name shown on its records. */
function favouriteIn(records, from) {
  const counts = new Map();
  for (const r of records) {
    if (!Number.isFinite(r.at) || r.at < from) continue;
    counts.set(r.mode, (counts.get(r.mode) ?? 0) + 1);
  }
  const top = [...counts.entries()].sort((a, b) => b[1] - a[1])[0];
  return top ? top[0] : null;
}

/**
 * @param {Record<string, {ms:number, count:number}>} days the day summary
 * @param {Array} records the record list, for the best typing speed of the week
 * @returns {{ from:string, to:string, days:Array<{day:string, ms:number, count:number}>,
 *             totalMs:number, count:number, practised:number, best:object, favourite:string|null }}
 */
export function weekSummary(days, records = [], now = Date.now()) {
  const keys = weekKeys(now);
  const list = keys.map((day) => ({ day, ms: days[day]?.ms ?? 0, count: days[day]?.count ?? 0 }));
  const start = new Date(now);
  start.setDate(start.getDate() - (WEEK_DAYS - 1));
  start.setHours(0, 0, 0, 0);
  return {
    from: keys[0],
    to: keys[keys.length - 1],
    days: list,
    totalMs: list.reduce((sum, d) => sum + d.ms, 0),
    count: list.reduce((sum, d) => sum + d.count, 0),
    practised: list.filter((d) => d.count > 0).length,
    best: bestIn(records, start.getTime()),
    favourite: favouriteIn(records, start.getTime()),
  };
}
