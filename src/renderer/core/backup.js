// 기록 내보내기·가져오기: 이 컴퓨터의 사용자·기록·진행 상황·내가 올린 글을 파일 하나로 옮깁니다.
// 맥 · 윈도우 · iPad를 함께 쓰는 사람이 계정 없이 기록을 들고 다니기 위한 것입니다.
//
// 넣지 않는 것: API 키 같은 비밀 값(core/secrets.js, 키체인에 있습니다), 앱 설정(테마·효과음은 기기마다
// 다릅니다), 그리고 용량이 큰 성경 전권 파일(core/bible-store.js, IndexedDB).
import { loadProfiles, loadProfileData, saveProfileData, cleanName, upsertProfile } from './profiles.js';
import { loadRecords, loadBests, replaceRecords } from './storage.js';
import { loadDays, replaceDays } from './practice-days.js';
import { replaceBests } from './best-records.js';
import { loadUserTexts, mergeUserTexts } from './user-content.js';

const APP = 'typing-warrior';
export const FORMAT = 1;
export const MAX_BACKUP_CHARS = 20_000_000; // about 20 MB of text

const PROFILE_ID = /^[\w-]{1,40}$/;

const isRecord = (r) =>
  Boolean(r) && typeof r.mode === 'string' && Number.isFinite(r.score) && Number.isFinite(r.at) && Number.isFinite(r.ms);

/** Everything worth carrying to another computer, as a plain object ready for JSON.stringify. */
export function exportBackup({ appVersion = '' } = {}) {
  const { profiles } = loadProfiles();
  return {
    app: APP,
    format: FORMAT,
    appVersion,
    exportedAt: Date.now(),
    profiles: profiles.map((p) => ({
      id: p.id,
      name: p.name,
      createdAt: Number.isFinite(p.createdAt) ? p.createdAt : Date.now(),
      setup: p.setup === true,
      data: loadProfileData(p.id),
      records: loadRecords(p.id),
      bests: loadBests(p.id),
      days: loadDays(p.id),
    })),
    userTexts: loadUserTexts(),
  };
}

/** The file name offered when saving, with the day in the computer's own time zone. */
export const backupFileName = () => `typing-warrior-${new Date().toLocaleDateString('sv-SE')}.json`;

const looksLikeBackup = (v) =>
  Boolean(v) && typeof v === 'object' && v.app === APP && Number.isInteger(v.format) && Array.isArray(v.profiles);

/**
 * Read a backup file.
 * @throws {Error} with message 'too-large' | 'not-json' | 'not-backup' | 'newer-format'
 */
export function parseBackup(text) {
  if (typeof text !== 'string' || text.length > MAX_BACKUP_CHARS) throw new Error('too-large');
  let parsed;
  try {
    parsed = JSON.parse(text);
  } catch (error) {
    console.warn('The backup file is not JSON.', error);
    throw new Error('not-json');
  }
  if (!looksLikeBackup(parsed)) throw new Error('not-backup');
  if (parsed.format > FORMAT) throw new Error('newer-format');
  return parsed;
}

/** One profile out of the file. Anything malformed is dropped rather than stored. */
function importProfile(profile) {
  const name = cleanName(profile?.name);
  if (typeof profile?.id !== 'string' || !PROFILE_ID.test(profile.id) || !name) return false;
  upsertProfile({
    id: profile.id,
    name,
    createdAt: Number.isFinite(profile.createdAt) ? profile.createdAt : Date.now(),
    setup: profile.setup === true,
  });
  // Each of these validates again on its own, so a damaged file cannot poison the app.
  saveProfileData(profile.id, profile.data ?? {});
  const records = Array.isArray(profile.records) ? profile.records.filter(isRecord) : [];
  replaceRecords(profile.id, records);
  replaceBests(profile.id, profile.bests, records);
  replaceDays(profile.id, profile.days);
  return true;
}

/**
 * Put a backup into this computer. A user the file and this computer share (same id) is replaced by
 * the file's copy; every other user here is left alone. So bringing the same file in twice changes
 * nothing the second time, and nothing on this computer is lost that the file does not cover.
 * @returns {{ added:number, updated:number, texts:number, skipped:number }}
 */
export function importBackup(backup) {
  const here = new Set(loadProfiles().profiles.map((p) => p.id));
  const result = { added: 0, updated: 0, texts: 0, skipped: 0 };
  for (const profile of backup.profiles) {
    const existed = here.has(profile?.id);
    if (!importProfile(profile)) result.skipped += 1;
    else if (existed) result.updated += 1;
    else result.added += 1;
  }
  result.texts = Array.isArray(backup.userTexts) ? mergeUserTexts(backup.userTexts) : 0;
  return result;
}
