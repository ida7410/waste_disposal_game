// Saved level progress and the data layout (SPEC.md 7.3). No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { setProgressLayout, recordLevel, bestAccuracy, isUnlocked, hasProgress } from '../js/progress.js';

const KEY = 'sortright.progress.v2';

function memoryStore(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

const OLD = JSON.stringify({ modes: { 'quick-sort': { 1: { best: 0.9 } } } }); // saved before layouts existed

test('a data layout change clears level progress, once', () => {
  const store = memoryStore({ [KEY]: OLD });
  setProgressLayout('0.3.0', store);
  assert.equal(store.map.has(KEY), false);
  assert.equal(bestAccuracy('quick-sort', 1, store), null);
  assert.equal(hasProgress(store), false, 'nothing counts as started');
});

test('the same major.minor (a patch bump) keeps progress', () => {
  const store = memoryStore();
  setProgressLayout('0.3.0', store);
  recordLevel('quick-sort', 1, 0.9, store);
  setProgressLayout('0.3.1', store);
  assert.equal(bestAccuracy('quick-sort', 1, store), 0.9);
  assert.equal(hasProgress(store), true);
});

test('a minor bump after saving clears what was saved on the old layout', () => {
  const store = memoryStore();
  setProgressLayout('0.3.0', store);
  recordLevel('quick-sort', 1, 0.9, store);
  setProgressLayout('0.4.0', store);
  assert.equal(bestAccuracy('quick-sort', 1, store), null);
});

test('only level progress is cleared: other sortright keys are left alone', () => {
  const store = memoryStore({
    [KEY]: OLD,
    'sortright.player.v1': '{"playerId":"p","token":"t"}',
    'sortright.privacy.v1': 'ok',
    'sortright.nickname.v1': 'Bin Boss',
  });
  setProgressLayout('0.3.0', store);
  assert.equal(store.map.has(KEY), false);
  assert.equal(store.map.get('sortright.player.v1'), '{"playerId":"p","token":"t"}');
  assert.equal(store.map.get('sortright.privacy.v1'), 'ok');
  assert.equal(store.map.get('sortright.nickname.v1'), 'Bin Boss');
});

test('levels unlock as before on the current layout', () => {
  const store = memoryStore();
  setProgressLayout('0.3.0', store);
  const order = [1, 2, 3, 4];
  assert.equal(isUnlocked('prep-sort', 2, order, store), false);
  recordLevel('prep-sort', 1, 0.7, store);
  assert.equal(isUnlocked('prep-sort', 2, order, store), true);
});

test('blocked storage: progress just does not persist', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => setProgressLayout('0.3.0', blocked));
  assert.equal(recordLevel('quick-sort', 1, 0.9, blocked), false);
  assert.equal(hasProgress(blocked), false);
});
