// Today's result on Home (SPEC 17.1): the count and the ticks come from the same stored marks.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { markDailyDone, dailyResult, DAILY_KEY } from '../js/daily.js';

// A tiny in-memory storage, like localStorage.
function memoryStore() {
  const data = new Map();
  return { getItem: (k) => (data.has(k) ? data.get(k) : null), setItem: (k, v) => data.set(k, String(v)) };
}
const NOON = new Date('2026-12-10T17:00:00Z');

test('the count comes from the marks: one ↺ among five ticks is 4 of 5, never 5 of 5', () => {
  const store = memoryStore();
  // A result that disagrees with itself (count 5, but one mark is a retry) is stored as its marks say.
  markDailyDone(NOON, store, { score: 40, correct: 5, total: 5, marks: [true, true, true, false, true] });
  const r = dailyResult(NOON, store);
  assert.deepEqual(r.marks, [true, true, true, false, true]);
  assert.equal(r.correct, 4);
  assert.equal(r.total, 5);
});

test('with the marks stored, a stored count that disagrees is ignored', () => {
  const store = memoryStore();
  store.setItem(DAILY_KEY, JSON.stringify({ day: '2026-12-10', score: 40, correct: 5, total: 5, marks: [true, false, true, true, true] }));
  assert.equal(dailyResult(NOON, store).correct, 4);
});

test('an older marker without marks keeps its stored count', () => {
  const store = memoryStore();
  store.setItem(DAILY_KEY, JSON.stringify({ day: '2026-12-10', score: 30, correct: 3, total: 5 }));
  const r = dailyResult(NOON, store);
  assert.equal(r.correct, 3);
  assert.equal(r.marks, null);
});
