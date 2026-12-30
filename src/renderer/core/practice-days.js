// 날짜별 연습 합계(연속 연습일, 오늘·전체 연습 시간, 연습 횟수).
// 기록 목록은 최근 200개만 남지만 이 요약은 하루에 한 줄씩만 쌓이므로 오래된 날짜가 잘리지 않습니다.
// 사용자(프로필)마다 따로 두고, 이 컴퓨터의 localStorage에만 저장합니다.

const daysKey = (id) => `tw.days.${id}`;
const MAX_DAYS = 3660; // about ten years; older days are dropped
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Local calendar day of a time, as YYYY-MM-DD. */
export const dayKey = (time) => new Date(time).toLocaleDateString('sv-SE');

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn(`Could not read ${key}.`, error);
    return null;
  }
}

function write(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`Could not save ${key}.`, error);
    return false;
  }
}

const isEntry = (value) =>
  Boolean(value) && typeof value === 'object' &&
  Number.isFinite(value.ms) && value.ms >= 0 &&
  Number.isInteger(value.count) && value.count >= 0;

/** Keep only well-formed days, newest first, at most MAX_DAYS of them. */
function clean(stored) {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  const entries = Object.entries(stored)
    .filter(([day, value]) => DAY.test(day) && isEntry(value))
    .sort(([a], [b]) => (a < b ? 1 : -1))
    .slice(0, MAX_DAYS)
    .map(([day, { ms, count }]) => [day, { ms, count }]);
  return Object.fromEntries(entries);
}

/** The saved summary for a profile ({} when there is none yet). */
export const loadDays = (profileId) => Object.freeze(clean(read(daysKey(profileId))));

/** Day summary of a record list, used once to carry an older install's history over. */
export function daysFromRecords(records) {
  const days = {};
  for (const r of records) {
    if (!Number.isFinite(r.at) || !Number.isFinite(r.ms)) continue;
    const day = dayKey(r.at);
    const entry = days[day] ?? { ms: 0, count: 0 };
    days[day] = { ms: entry.ms + Math.max(0, r.ms), count: entry.count + 1 };
  }
  return clean(days);
}

/**
 * The profile's day summary, built from `records` the first time (older installs had no summary).
 * Only the days still in the record list can be recovered, so this runs before the first new session is added.
 */
export function ensureDays(profileId, records = []) {
  const stored = read(daysKey(profileId));
  if (stored) return Object.freeze(clean(stored));
  const days = daysFromRecords(records);
  write(daysKey(profileId), days);
  return Object.freeze(days);
}

/**
 * Add one finished session. `records` are the profile's records *before* this one, used only
 * when the summary has to be built for the first time.
 */
export function addPractice(profileId, records, { at = Date.now(), ms = 0 } = {}) {
  const current = ensureDays(profileId, records);
  const day = dayKey(at);
  const entry = current[day] ?? { ms: 0, count: 0 };
  const days = clean({ ...current, [day]: { ms: entry.ms + Math.max(0, ms), count: entry.count + 1 } });
  write(daysKey(profileId), days);
  return Object.freeze(days);
}

/** Puts a whole day summary in place of a profile's own (bringing in a backup). Malformed days are dropped. */
export function replaceDays(profileId, days) {
  const cleaned = clean(days);
  write(daysKey(profileId), cleaned);
  return Object.freeze(cleaned);
}

export function clearDays(profileId) {
  try {
    localStorage.removeItem(daysKey(profileId));
  } catch (error) {
    console.warn('Could not remove the day summary.', error);
  }
}

/** Days practiced in a row, counting back from today (yesterday still counts until today's first session). */
export function streakDays(days, now = Date.now()) {
  const cursor = new Date(now);
  if (!days[dayKey(cursor)]) cursor.setDate(cursor.getDate() - 1);
  let count = 0;
  while (days[dayKey(cursor)]) {
    count += 1;
    cursor.setDate(cursor.getDate() - 1);
  }
  return count;
}

export const totalMs = (days) => Object.values(days).reduce((sum, d) => sum + d.ms, 0);
export const totalCount = (days) => Object.values(days).reduce((sum, d) => sum + d.count, 0);
export const todayMs = (days, now = Date.now()) => days[dayKey(now)]?.ms ?? 0;
