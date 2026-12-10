// The run in progress (SPEC.md 17.4): saving, expiry, data layout, and resuming a round. No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { saveRun, loadRun, clearRun, RUN_KEY, RUN_EXPIRES_MS } from '../js/run-save.js';
import { createRound, record, startRound, resumeRound } from '../js/round.js';

const NOW = new Date('2026-12-09T17:00:00Z');
const LAYOUT = '0.3';

function memoryStore() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}

const run = (over = {}) => ({
  mode: 'quick-sort', level: 2, dataVersion: '0.3.0', itemIds: ['a', 'b', 'c'],
  results: [{ itemId: 'a', correct: true, answer: { itemId: 'a', ms: 900, bin: 'blue' } }],
  startedAt: NOW.toISOString(), ...over,
});

test('a saved run comes back as it was', () => {
  const store = memoryStore();
  assert.equal(saveRun(run(), { now: NOW, store }), true);
  const back = loadRun({ now: NOW, layout: LAYOUT, store });
  assert.equal(back.mode, 'quick-sort');
  assert.equal(back.level, 2);
  assert.deepEqual(back.itemIds, ['a', 'b', 'c']);
  assert.equal(back.results[0].answer.bin, 'blue');
});

test('a run expires 24 hours after it was last saved', () => {
  const store = memoryStore();
  saveRun(run(), { now: NOW, store });
  const almost = new Date(NOW.getTime() + RUN_EXPIRES_MS - 1000);
  assert.ok(loadRun({ now: almost, layout: LAYOUT, store }));
  const later = new Date(NOW.getTime() + RUN_EXPIRES_MS + 1000);
  assert.equal(loadRun({ now: later, layout: LAYOUT, store }), null);
  assert.equal(store.map.has(RUN_KEY), false, 'expired runs are dropped');
});

test('a run from another data layout is dropped', () => {
  const store = memoryStore();
  saveRun(run({ dataVersion: '0.2.0' }), { now: NOW, store });
  assert.equal(loadRun({ now: NOW, layout: LAYOUT, store }), null);
  assert.equal(store.map.has(RUN_KEY), false);
});

test('a patch bump keeps the run (the layout is major.minor)', () => {
  const store = memoryStore();
  saveRun(run({ dataVersion: '0.3.1' }), { now: NOW, store });
  assert.ok(loadRun({ now: NOW, layout: LAYOUT, store }));
});

test('damaged or unexpected saved data is ignored and cleared', () => {
  const store = memoryStore();
  store.setItem(RUN_KEY, '{not json');
  assert.equal(loadRun({ now: NOW, layout: LAYOUT, store }), null);
  store.setItem(RUN_KEY, JSON.stringify({ mode: 'quick-sort', itemIds: 'nope', results: [] }));
  assert.equal(loadRun({ now: NOW, layout: LAYOUT, store }), null);
  assert.equal(store.map.has(RUN_KEY), false);
});

test('a blocked store never throws: saving says no, loading says nothing saved', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.equal(saveRun(run(), { now: NOW, store: blocked }), false);
  assert.equal(loadRun({ now: NOW, layout: LAYOUT, store: blocked }), null);
  assert.doesNotThrow(() => clearRun(blocked));
  assert.equal(loadRun({ now: NOW, layout: LAYOUT, store: null }), null);
});

test('clearRun removes the saved run', () => {
  const store = memoryStore();
  saveRun(run(), { now: NOW, store });
  clearRun(store);
  assert.equal(loadRun({ now: NOW, layout: LAYOUT, store }), null);
});

// ---- Resuming a round ----

const ITEMS = [{ id: 'a', bin: 'blue' }, { id: 'b', bin: 'green' }, { id: 'c', bin: 'garbage' }];

test('resuming keeps the saved order and answers, and continues at the next item', () => {
  const fresh = createRound(ITEMS, { rng: null });
  const answered = record(fresh, { itemId: 'b', correct: true, answer: { itemId: 'b' } }).round;
  const back = resumeRound(createRound(ITEMS, { rng: null }), { itemIds: ['c', 'b', 'a'], results: answered.results });
  assert.deepEqual(back.items.map((it) => it.id), ['c', 'b', 'a'], 'the saved order, not the data order');
  assert.equal(back.results.length, 1);
  assert.equal(back.index, 1, 'the item after the answered one');
});

test('a saved run that no longer matches the data is not resumed', () => {
  const round = createRound(ITEMS, { rng: null });
  assert.equal(resumeRound(round, { itemIds: ['a', 'zzz', 'c'], results: [] }), null);
  assert.equal(resumeRound(round, { itemIds: ['a', 'b'], results: [] }), null, 'missing an item');
  assert.equal(startRound(round, { itemIds: ['a', 'zzz', 'c'], results: [] }), round, 'falls back to a fresh round');
  assert.equal(startRound(round, null), round);
});

test("Today's sort is resumable only on its own Toronto day (SPEC 17.4)", () => {
  const store = memoryStore();
  const daily = { mode: 'daily', day: '2026-12-09', dataVersion: '0.3.0', itemIds: ['a', 'b'], results: [{ itemId: 'a' }], startedAt: NOW.toISOString() };
  saveRun(daily, { now: NOW, store });
  assert.ok(loadRun({ now: new Date('2026-12-09T23:00:00Z'), layout: LAYOUT, store }), 'still Dec 9 in Toronto');
  assert.equal(loadRun({ now: new Date('2026-12-10T05:30:00Z'), layout: LAYOUT, store }), null, 'Dec 10 in Toronto');
  assert.equal(store.map.has(RUN_KEY), false);
});
