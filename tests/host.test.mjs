// Host settings (SPEC.md 15.1): window.Sortify first, window.SortRight still works.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { hostSetting } from '../js/host.js';
import { resolveDataUrl, DEFAULT_DATA_URL } from '../js/data.js';
import { apiUrl, API_URL } from '../js/config.js';
import { emit } from '../js/events.js';

test('the Sortify name works on its own', () => {
  const host = { Sortify: { dataUrl: 'https://x.test/items.json', apiUrl: 'https://api.test/' } };
  assert.equal(resolveDataUrl(host), 'https://x.test/items.json');
  assert.equal(apiUrl(host), 'https://api.test');
});

test('the older SortRight name still works on its own', () => {
  const host = { SortRight: { dataUrl: 'https://old.test/items.json' } };
  assert.equal(resolveDataUrl(host), 'https://old.test/items.json');
});

test('Sortify wins for a key when both are set; a key only SortRight sets still comes from SortRight', () => {
  const host = {
    Sortify: { dataUrl: 'https://new.test/items.json' },
    SortRight: { dataUrl: 'https://old.test/items.json', apiUrl: 'https://old-api.test' },
  };
  assert.equal(resolveDataUrl(host), 'https://new.test/items.json');
  assert.equal(apiUrl(host), 'https://old-api.test');
  assert.equal(hostSetting('dataUrl', host), 'https://new.test/items.json');
});

test('the host is read on every call, not once at import', () => {
  const host = {};
  assert.equal(resolveDataUrl(host), DEFAULT_DATA_URL);
  host.Sortify = { dataUrl: 'https://later.test/items.json' };
  assert.equal(resolveDataUrl(host), 'https://later.test/items.json');
  host.Sortify = {};
  assert.equal(resolveDataUrl(host), DEFAULT_DATA_URL);
});

test('apiUrl null in Sortify switches online features off; without a setting the API is this website', () => {
  assert.equal(apiUrl({ Sortify: { apiUrl: null } }), null);
  assert.equal(apiUrl({ Sortify: { apiUrl: false } }), null);
  assert.equal(apiUrl({}), API_URL);
  assert.equal(apiUrl(undefined), API_URL);
});

test('the event hook: Sortify.onEvent is called, and wins over SortRight.onEvent', () => {
  const seen = [];
  const old = [];
  const host = {
    Sortify: { onEvent: (e) => seen.push(e) },
    SortRight: { onEvent: (e) => old.push(e) },
  };
  assert.equal(emit('level_start', { mode: 'quick-sort' }, host), true);
  assert.deepEqual(seen, [{ type: 'level_start', mode: 'quick-sort' }]);
  assert.deepEqual(old, []);
});

test('no host settings at all: the defaults, and nothing to call', () => {
  assert.equal(hostSetting('onEvent', {}), undefined);
  assert.equal(emit('level_end', {}, {}), false);
});
