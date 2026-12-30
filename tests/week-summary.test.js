import { test } from 'node:test';
import assert from 'node:assert/strict';

const store = new Map();
globalThis.localStorage = {
  getItem: (key) => (store.has(key) ? store.get(key) : null),
  setItem: (key, value) => store.set(key, String(value)),
  removeItem: (key) => store.delete(key),
};

const { weekSummary, weekKeys, WEEK_DAYS } = await import('../src/renderer/core/week-summary.js');
const { dayKey } = await import('../src/renderer/core/practice-days.js');

/** Noon, `back` days ago — noon so a time zone shift cannot move the day. */
function daysAgo(back) {
  const date = new Date();
  date.setHours(12, 0, 0, 0);
  date.setDate(date.getDate() - back);
  return date;
}

const now = daysAgo(0).getTime();

test('the window is the seven days ending today, oldest first', () => {
  const keys = weekKeys(now);
  assert.equal(keys.length, WEEK_DAYS);
  assert.equal(keys[6], dayKey(now));
  assert.equal(keys[0], dayKey(daysAgo(6)));
  assert.deepEqual([...keys].sort(), keys, '오래된 날짜가 먼저 와야 합니다');
});

test('days outside the window are left out of the totals', () => {
  const days = {
    [dayKey(daysAgo(0))]: { ms: 60_000, count: 2 },
    [dayKey(daysAgo(3))]: { ms: 120_000, count: 1 },
    [dayKey(daysAgo(30))]: { ms: 999_000, count: 50 }, // a month ago
  };
  const summary = weekSummary(days, [], now);
  assert.equal(summary.totalMs, 180_000);
  assert.equal(summary.count, 3);
  assert.equal(summary.practised, 2);
  assert.equal(summary.days.length, WEEK_DAYS);
});

test('the best score of the week comes from this week only', () => {
  const records = [
    { mode: 'words-ko', label: '단어', score: 410, ms: 1000, at: daysAgo(1).getTime() },
    { mode: 'words-ko', label: '단어', score: 380, ms: 1000, at: daysAgo(2).getTime() },
    { mode: 'jamo-ko', label: '자리', score: 900, ms: 1000, at: daysAgo(20).getTime() }, // too old
  ];
  const summary = weekSummary({}, records, now);
  assert.equal(summary.best.score, 410);
  assert.equal(summary.favourite, 'words-ko');
});

test('a week with nothing in it reports zeros rather than failing', () => {
  const summary = weekSummary({}, [], now);
  assert.equal(summary.totalMs, 0);
  assert.equal(summary.practised, 0);
  assert.equal(summary.best.score, 0);
  assert.equal(summary.favourite, null);
  assert.equal(summary.days.every((d) => d.ms === 0 && d.count === 0), true);
});
