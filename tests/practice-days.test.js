import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';

// A small in-memory stand-in for the browser's localStorage.
const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const days = await import('../src/renderer/core/practice-days.js');
const profiles = await import('../src/renderer/core/profiles.js');
const storage = await import('../src/renderer/core/storage.js');

beforeEach(() => store.clear());

/** Local midnight `back` days before `now`, so the tests do not depend on the time zone. */
const daysAgo = (back, now = Date.now()) => {
  const date = new Date(now);
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - back);
  return date.getTime();
};

const record = (back, ms) => ({ mode: 'words-ko', label: 'x', score: 1, accuracy: 100, ms, at: daysAgo(back) });

test('a day summary is built once from the records that are still kept', () => {
  const summary = days.ensureDays('p1', [record(0, 1000), record(0, 2000), record(3, 500)]);
  assert.equal(Object.keys(summary).length, 2);
  assert.equal(days.totalMs(summary), 3500);
  assert.equal(days.totalCount(summary), 3);
  assert.equal(days.todayMs(summary), 3000);
  // Built only once: later calls read the saved summary and ignore the records.
  assert.deepEqual(days.ensureDays('p1', []), summary);
});

test('the streak counts back from today, and yesterday still counts before the first practice of the day', () => {
  const counted = (list) => days.streakDays(days.ensureDays('p1', list));
  assert.equal(counted([record(0, 1), record(1, 1), record(2, 1), record(4, 1)]), 3);
  store.clear();
  assert.equal(counted([record(1, 1), record(2, 1)]), 2); // nothing typed yet today
  store.clear();
  assert.equal(counted([record(2, 1), record(3, 1)]), 0); // the streak was broken yesterday
  store.clear();
  assert.equal(counted([]), 0);
});

test('a finished session is added to the day summary, which outlives the record list', () => {
  const id = profiles.loadProfiles('나').activeId;
  for (let i = 0; i < 205; i += 1) storage.addRecord({ mode: 'words-ko', label: 'x', score: 1, accuracy: 100, ms: 1000 });
  assert.equal(storage.loadRecords(id).length, 200, 'the record list is still capped');
  const summary = days.loadDays(id);
  assert.equal(days.totalCount(summary), 205, 'every session is still counted');
  assert.equal(days.totalMs(summary), 205_000);
});

test('an older install keeps the days it can still see, and goes on from there', () => {
  const id = profiles.loadProfiles('나').activeId;
  store.set(`tw.records.${id}`, JSON.stringify([record(1, 4000), record(2, 1000)]));
  storage.addRecord({ mode: 'jamo-ko', label: 'x', score: 1, accuracy: 100, ms: 2000 });
  const summary = days.loadDays(id);
  assert.equal(days.totalMs(summary), 7000);
  assert.equal(days.totalCount(summary), 3);
  assert.equal(days.streakDays(summary), 3);
});

test('resetting or removing a profile clears its day summary too', () => {
  const first = profiles.loadProfiles('나').activeId;
  storage.addRecord({ mode: 'words-ko', label: 'x', score: 1, accuracy: 100, ms: 1000 });
  const second = profiles.addProfile('민수');
  storage.addRecord({ mode: 'words-ko', label: 'x', score: 1, accuracy: 100, ms: 2000 });
  assert.equal(days.totalMs(days.loadDays(first)), 1000);
  assert.equal(days.totalMs(days.loadDays(second)), 2000);
  profiles.resetProfile(first);
  assert.deepEqual(days.loadDays(first), {});
  profiles.removeProfile(second);
  assert.equal(store.has(`tw.days.${second}`), false);
});

test('a damaged summary is ignored entry by entry', () => {
  store.set('tw.days.p1', JSON.stringify({ '2026-12-30': { ms: 500, count: 2 }, nonsense: { ms: 1 }, '2026-12-31': null }));
  const summary = days.loadDays('p1');
  assert.deepEqual(Object.keys(summary), ['2026-12-30']);
  assert.equal(days.totalMs(summary), 500);
});
