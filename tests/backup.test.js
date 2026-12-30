import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// A small in-memory stand-in for the browser's localStorage.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const backup = await import('../src/renderer/core/backup.js');
const profiles = await import('../src/renderer/core/profiles.js');
const storage = await import('../src/renderer/core/storage.js');
const days = await import('../src/renderer/core/practice-days.js');
const texts = await import('../src/renderer/core/user-content.js');

beforeEach(() => store.clear());

const record = (score, at) => ({ mode: 'words-ko', label: '단어', score, accuracy: 97, ms: 60_000, at });

/** A computer with one user who has practised, as a parsed backup file. */
function makeBackup(name = '나') {
  profiles.loadProfiles(name);
  const id = profiles.loadProfiles().activeId;
  storage.replaceRecords(id, [record(300, 1_700_000_000_000), record(250, 1_600_000_000_000)]);
  days.replaceDays(id, { '2026-12-29': { ms: 60_000, count: 1 }, '2026-12-30': { ms: 120_000, count: 2 } });
  profiles.saveProfileData(id, { lang: 'ko', completedStages: ['ko-home', 'ko-top'], acidCleared: 4 });
  return { id, file: JSON.parse(JSON.stringify(backup.exportBackup({ appVersion: '1.2.0' }))) };
}

test('a backup carries the user, their records, day totals and progress', () => {
  const { id, file } = makeBackup('규현');
  assert.equal(file.app, 'typing-warrior');
  assert.equal(file.format, 1);
  const person = file.profiles.find((p) => p.id === id);
  assert.equal(person.name, '규현');
  assert.equal(person.records.length, 2);
  assert.equal(person.data.acidCleared, 4);
  assert.deepEqual(Object.keys(person.days).sort(), ['2026-12-29', '2026-12-30']);
});

test('a backup never carries secrets or app settings', () => {
  store.set('tw.secret.api-bible', 'SECRET-VALUE-NOT-FOR-EXPORT');
  storage.saveSettings({ ...storage.DEFAULT_SETTINGS, theme: 'dark' });
  const { file } = makeBackup();
  const json = JSON.stringify(file);
  assert.ok(!json.includes('SECRET-VALUE-NOT-FOR-EXPORT'), '비밀 값이 파일에 들어가면 안 됩니다');
  assert.ok(!json.includes('"theme"'), '앱 설정은 기기마다 달라 넣지 않습니다');
});

test('importing on an empty computer brings the user over whole', () => {
  const { id, file } = makeBackup('규현');
  store.clear();

  const result = backup.importBackup(file);
  assert.equal(result.added, 1);
  assert.equal(result.updated, 0);
  assert.equal(storage.loadRecords(id).length, 2);
  assert.equal(days.totalCount(days.loadDays(id)), 3);
  assert.deepEqual(profiles.loadProfileData(id).completedStages, ['ko-home', 'ko-top']);
  assert.ok(profiles.loadProfiles().profiles.some((p) => p.name === '규현'));
});

test('importing the same file twice changes nothing the second time', () => {
  const { id, file } = makeBackup();
  store.clear();

  backup.importBackup(file);
  const second = backup.importBackup(file);
  assert.equal(second.added, 0);
  assert.equal(second.updated, 1);
  assert.equal(profiles.loadProfiles().profiles.filter((p) => p.id === id).length, 1);
  assert.equal(storage.loadRecords(id).length, 2);
  assert.equal(days.totalCount(days.loadDays(id)), 3);
});

test('a user only this computer has is left alone', () => {
  const { file } = makeBackup('규현');
  store.clear();
  profiles.loadProfiles('이 컴퓨터 사람');
  const mineId = profiles.loadProfiles().activeId;
  storage.replaceRecords(mineId, [record(999, 1_650_000_000_000)]);

  backup.importBackup(file);
  assert.equal(storage.loadRecords(mineId).length, 1, '여기 있던 기록은 그대로여야 합니다');
  assert.equal(profiles.loadProfiles().profiles.length, 2);
});

test('a file that is not a backup is refused before anything is written', () => {
  profiles.loadProfiles('나');
  const before = store.size;
  for (const [text, message] of [
    ['not json at all', 'not-json'],
    ['{"app":"something-else","format":1,"profiles":[]}', 'not-backup'],
    ['{"app":"typing-warrior","format":99,"profiles":[]}', 'newer-format'],
    ['x'.repeat(backup.MAX_BACKUP_CHARS + 1), 'too-large'],
  ]) {
    assert.throws(() => backup.parseBackup(text), { message }, message);
  }
  assert.equal(store.size, before);
});

test('a damaged entry inside a backup is skipped, the healthy ones still arrive', () => {
  const { file } = makeBackup('규현');
  store.clear();
  file.profiles.push({ id: '', name: '이름 없는 id' }, { id: 'ok-id', name: '   ' });
  file.profiles[0].records.push({ mode: 'words-ko' }); // no score, no time
  file.profiles[0].days['nonsense'] = { ms: 'lots' };

  const result = backup.importBackup(file);
  assert.equal(result.skipped, 2);
  assert.equal(result.added, 1);
  const id = file.profiles[0].id;
  assert.equal(storage.loadRecords(id).length, 2, '망가진 기록만 빠져야 합니다');
  assert.deepEqual(Object.keys(days.loadDays(id)).sort(), ['2026-12-29', '2026-12-30']);
});

test('texts I uploaded come over and are not duplicated', () => {
  const work = { id: 'user-1', title: '내가 올린 글', lang: 'ko', pieces: [{ title: '1', lines: ['한 줄'] }] };
  profiles.loadProfiles('나');
  texts.addUserText(work);
  const file = JSON.parse(JSON.stringify(backup.exportBackup()));
  assert.equal(file.userTexts.length, 1);

  backup.importBackup(file);
  backup.importBackup(file);
  assert.equal(texts.loadUserTexts().length, 1);
  assert.equal(texts.loadUserTexts()[0].title, '내가 올린 글');
});
