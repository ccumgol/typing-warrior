import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// A small in-memory stand-in for the browser's localStorage.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const profiles = await import('../src/renderer/core/profiles.js');
const storage = await import('../src/renderer/core/storage.js');
const backup = await import('../src/renderer/core/backup.js');

const HISTORY = 200; // how many sessions the record list keeps

beforeEach(() => store.clear());

const session = (score, mode = 'words-ko', label = '단어') => ({ mode, label, score, accuracy: 100, ms: 1000 });
const playMany = (count, score, mode) => {
  for (let i = 0; i < count; i += 1) storage.addRecord(session(score, mode));
};
const activeId = () => profiles.loadProfiles('나').activeId;
const roundTrip = () => JSON.parse(JSON.stringify(backup.exportBackup()));

test('my best score outlives the record list', () => {
  const id = activeId();
  storage.addRecord(session(500));
  playMany(HISTORY + 5, 300);

  assert.ok(!storage.loadRecords(id).some((r) => r.score === 500), 'the old session itself has left the list');
  assert.equal(storage.bestScore('words-ko'), 500);
});

test('a lower score is not announced as a new best after the old best left the list', () => {
  storage.addRecord(session(500));
  playMany(HISTORY + 5, 300);

  assert.equal(storage.addRecord(session(400)).isBest, false);
  assert.equal(storage.addRecord(session(501)).isBest, true);
  assert.equal(storage.bestScore('words-ko'), 501);
});

test('the best of a mode I stopped playing stays, with its name and how often I played it', () => {
  const id = activeId();
  storage.addRecord(session(420, 'longtext-jindallae', '📖 진달래꽃 · 1'));
  storage.addRecord(session(410, 'longtext-jindallae', '📖 진달래꽃 · 2'));
  playMany(HISTORY, 300);

  const best = storage.loadBests(id)['longtext-jindallae'];
  assert.equal(best.score, 420);
  assert.equal(best.count, 2);
  assert.match(best.label, /진달래꽃/);
});

test('an older install keeps the bests still in its record list, even when the list is full', () => {
  const id = activeId();
  const old = Array.from({ length: HISTORY }, (_, i) => ({ ...session(i === HISTORY - 1 ? 700 : 200), at: 2_000_000 - i }));
  store.set(profiles.recordsKey(id), JSON.stringify(old)); // as 1.2.0 left it: records only, best is the oldest

  assert.equal(storage.bestScore('words-ko'), 700, 'shown before anything new is typed');
  storage.addRecord(session(250)); // pushes the 700 out of the list
  assert.equal(storage.bestScore('words-ko'), 700);
  assert.equal(storage.loadBests(id)['words-ko'].count, HISTORY + 1);
});

test('users do not share bests, and clearing or removing a user clears theirs', () => {
  const first = activeId();
  storage.addRecord(session(500));
  const second = profiles.addProfile('둘째');
  assert.equal(storage.bestScore('words-ko'), 0);
  storage.addRecord(session(350));

  profiles.resetProfile(first);
  assert.equal(storage.bestScore('words-ko', first), 0);
  assert.equal(storage.bestScore('words-ko', second), 350);

  profiles.removeProfile(second);
  assert.ok(![...store.keys()].some((key) => key.includes(second)), 'nothing of the removed user stays behind');
});

test('a backup carries bests that have left the record list', () => {
  const id = activeId();
  storage.addRecord(session(500));
  playMany(HISTORY + 5, 300);
  const file = roundTrip();
  store.clear();

  backup.importBackup(file);
  assert.equal(storage.bestScore('words-ko', id), 500);
});

test('a backup made by 1.2.0, which has no bests, still brings the bests in its records', () => {
  const id = activeId();
  storage.addRecord(session(480));
  const file = roundTrip();
  for (const person of file.profiles) delete person.bests;
  store.clear();

  backup.importBackup(file);
  assert.equal(storage.bestScore('words-ko', id), 480);
});

test('damaged bests are dropped without harming the healthy ones', () => {
  const id = activeId();
  storage.addRecord(session(480));
  const file = roundTrip();
  Object.assign(file.profiles[0].bests, { 'words-en': { score: 'fast' }, shooter: null, puzzle: { score: 9, label: 5, count: -3 } });
  store.clear();

  backup.importBackup(file);
  assert.deepEqual(Object.keys(storage.loadBests(id)), ['words-ko']);

  store.set(`tw.bests.${id}`, '{broken');
  assert.equal(storage.bestScore('words-ko', id), 480, 'the record list still answers');
});
