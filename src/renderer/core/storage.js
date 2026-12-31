// Persists settings and practice records in localStorage, validating what it reads back.
// Records belong to the active profile (core/profiles.js); app-wide settings are shared by all profiles.
import { loadProfiles, recordsKey, PROFILE_KEYS } from './profiles.js';
import { addPractice } from './practice-days.js';
import { readBests, addToBests } from './best-records.js';

const SETTINGS_KEY = 'tw.settings.v1';
const MAX_HISTORY = 200;

/** Text size multipliers offered for the games. */
export const GAME_TEXT_SCALES = Object.freeze([1, 1.25, 1.5, 1.75, 2]);

export const DEFAULT_SETTINGS = Object.freeze({
  theme: 'dark',
  lang: 'ko', // practice language
  uiLang: null, // display language; null = follow the system language
  showKeyboard: true,
  showFingers: true,
  sound: true,
  gameTextScale: 1.25,
  soundPack: 'classic',
  shooterSoundPack: 'warzone',
  shortcutPlatform: null,
  acidMode: 'endless', // 단어블록게임: endless | stage
  acidCleared: 0, // highest 단어블록게임 stage level cleared
  longTextProgress: {}, // 긴 글: { 'bible-ko': { chapter, verse }, jindallae: … }
  longTextId: 'bible-ko', // 긴 글: last text practiced (PROFILE_DEFAULTS has the same value)
  completedStages: [],
});

function readJson(key) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : null;
  } catch (error) {
    console.warn(`Could not read ${key}, using defaults.`, error);
    return null;
  }
}

function writeJson(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
    return true;
  } catch (error) {
    console.warn(`Could not save ${key}.`, error);
    return false;
  }
}

const isPosInt = (v) => Number.isInteger(v) && v >= 0;
const isProgress = (v) =>
  Boolean(v) && typeof v === 'object' && !Array.isArray(v) &&
  Object.values(v).every((p) => p && isPosInt(p.chapter) && p.chapter >= 1 && isPosInt(p.verse));

export function loadSettings() {
  const stored = readJson(SETTINGS_KEY);
  if (!stored || typeof stored !== 'object') return DEFAULT_SETTINGS;
  const pick = (name, valid) => (valid(stored[name]) ? stored[name] : DEFAULT_SETTINGS[name]);
  const isBool = (v) => typeof v === 'boolean';
  return Object.freeze({
    theme: pick('theme', (v) => v === 'light' || v === 'dark'),
    lang: pick('lang', (v) => v === 'ko' || v === 'en'),
    uiLang: pick('uiLang', (v) => v === 'ko' || v === 'en'),
    showKeyboard: pick('showKeyboard', isBool),
    showFingers: pick('showFingers', isBool),
    sound: pick('sound', isBool),
    gameTextScale: pick('gameTextScale', (v) => GAME_TEXT_SCALES.includes(v)),
    soundPack: pick('soundPack', (v) => ['calm', 'classic', 'dopamine'].includes(v)),
    shooterSoundPack: pick('shooterSoundPack', (v) => ['calm', 'classic', 'dopamine', 'warzone'].includes(v)),
    shortcutPlatform: pick('shortcutPlatform', (v) => v === 'mac' || v === 'win'),
    acidMode: pick('acidMode', (v) => v === 'endless' || v === 'stage'),
    longTextProgress: pick('longTextProgress', isProgress),
    longTextId: pick('longTextId', (v) => typeof v === 'string' && /^[a-z0-9-]{1,40}$/.test(v)),
    acidCleared: pick('acidCleared', (v) => Number.isInteger(v) && v >= 0 && v <= 100),
    completedStages: pick('completedStages', (v) => Array.isArray(v) && v.every((s) => typeof s === 'string')),
  });
}

/** Saves the app-wide settings (per-profile values are saved by saveProfileData). */
export const saveSettings = (settings) =>
  writeJson(SETTINGS_KEY, Object.fromEntries(Object.entries(settings).filter(([key]) => !PROFILE_KEYS.includes(key))));

const isRecord = (r) =>
  r && typeof r.mode === 'string' && Number.isFinite(r.score) && Number.isFinite(r.at) && Number.isFinite(r.ms);

export function loadRecords(profileId = loadProfiles().activeId) {
  const stored = readJson(recordsKey(profileId));
  return Array.isArray(stored) ? stored.filter(isRecord) : [];
}

/** Best of every mode, { [mode]: { score, label, count } }: these stay when the session itself leaves the record list. */
export const loadBests = (profileId = loadProfiles().activeId) => readBests(profileId, loadRecords(profileId));

/** My best score in one mode, 0 when there is none yet (유령 대결이 이 값으로 달립니다). */
export const bestScore = (mode, profileId = loadProfiles().activeId) => Math.max(0, loadBests(profileId)[mode]?.score ?? 0);

/** Puts a whole record list in place of a profile's own (bringing in a backup). Newest first, capped like addRecord. */
export function replaceRecords(profileId, records) {
  const next = [...records].sort((a, b) => b.at - a.at).slice(0, MAX_HISTORY);
  writeJson(recordsKey(profileId), next);
  return next;
}

/**
 * Store a finished session. Returns { records, isBest }.
 * Only the newest MAX_HISTORY records are kept, so the session also goes into the day summary
 * (core/practice-days.js: streak and total practice time) and the bests by mode (core/best-records.js).
 * @param {{mode:string, label:string, score:number, accuracy:number, ms:number}} entry
 */
export function addRecord(entry) {
  const profileId = loadProfiles().activeId;
  const records = loadRecords(profileId);
  const record = Object.freeze({ ...entry, at: Date.now() });
  const previousBest = bestScore(entry.mode, profileId);
  const next = [record, ...records].slice(0, MAX_HISTORY);
  writeJson(recordsKey(profileId), next);
  // Both take the records from before this one: it is counted here, not twice.
  addPractice(profileId, records, record);
  addToBests(profileId, records, record);
  return { records: next, isBest: entry.score > previousBest };
}
