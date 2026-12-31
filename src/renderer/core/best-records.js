// 모드별 최고 기록. 기록 목록은 최근 200개만 남아서, 최고 기록을 세운 뒤 오래 치면 목록에서 밀려납니다.
// 그래서 모드마다 한 줄(최고 점수, 이름, 친 횟수)을 따로 둡니다.
// 사용자(프로필)마다 따로, 이 컴퓨터의 localStorage에만 저장합니다.

const bestsKey = (id) => `tw.bests.${id}`;

const isBest = (v) => Boolean(v) && typeof v === 'object' && Number.isFinite(v.score) && Number.isInteger(v.count) && v.count > 0;

/** Keep only well-formed entries: { [mode]: { score, label, count } }. */
function clean(stored) {
  if (!stored || typeof stored !== 'object' || Array.isArray(stored)) return {};
  return Object.fromEntries(Object.entries(stored)
    .filter(([, best]) => isBest(best))
    .map(([mode, { score, label, count }]) => [mode, { score, label: typeof label === 'string' ? label : '', count }]));
}

function read(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? clean(JSON.parse(raw)) : {};
  } catch (error) {
    console.warn(`Could not read ${key}.`, error);
    return {};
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

/** Bests of a record list (newest first, so the first label seen is the latest one). */
function bestsFromRecords(records) {
  const bests = new Map();
  for (const { mode, score, label } of records) {
    const best = bests.get(mode);
    bests.set(mode, best
      ? { ...best, score: Math.max(best.score, score), count: best.count + 1 }
      : { score, label: typeof label === 'string' ? label : '', count: 1 });
  }
  return bests;
}

/**
 * The saved bests together with what the record list shows. Taking the higher of the two carries over
 * an install that has only a record list, and never lowers a best that has already left the list.
 */
function combine(saved, records) {
  const bests = new Map(Object.entries(saved));
  for (const [mode, seen] of bestsFromRecords(records)) {
    const best = bests.get(mode);
    bests.set(mode, best
      ? { score: Math.max(best.score, seen.score), label: seen.label || best.label, count: Math.max(best.count, seen.count) }
      : seen);
  }
  return Object.freeze(Object.fromEntries(bests));
}

/** { [mode]: { score, label, count } } for a profile. `records` is the profile's record list. */
export const readBests = (profileId, records) => combine(read(bestsKey(profileId)), records);

/** Add one finished session. `records` are the profile's records *before* this one. */
export function addToBests(profileId, records, { mode, score, label = '' }) {
  const bests = new Map(Object.entries(readBests(profileId, records)));
  const best = bests.get(mode);
  bests.set(mode, { score: Math.max(best?.score ?? score, score), label: label || best?.label || '', count: (best?.count ?? 0) + 1 });
  write(bestsKey(profileId), Object.fromEntries(bests));
}

/** Puts bests in place of a profile's own (bringing in a backup; files from 1.2.0 have only `records`). */
export const replaceBests = (profileId, bests, records) => write(bestsKey(profileId), combine(clean(bests), records));

export function clearBests(profileId) {
  try {
    localStorage.removeItem(bestsKey(profileId));
  } catch (error) {
    console.warn('Could not remove the best records.', error);
  }
}
