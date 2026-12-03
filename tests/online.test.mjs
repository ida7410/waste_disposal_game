// js/config.js and js/online.js (O2): offline first, timeouts, test-code sign-in,
// anonymous players. Fake fetch and storage only; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_URL, apiUrl } from '../js/config.js';
import { createOnline, signInCodeFromHash } from '../js/online.js';

const BASE = 'https://api.example.test';
const CODE = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ'; // 43 chars, like a real token

function memoryStore() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

// routes: { 'GET /api/players/me': (init) => ({ status, body }) | Error | 'hang' }
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    const path = url.replace(BASE, '');
    calls.push({ path, init });
    const route = routes[`${init.method} ${path}`];
    const out = typeof route === 'function' ? route(init) : route;
    if (out === 'hang') {
      return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    }
    if (out instanceof Error || out === undefined) throw out ?? new Error('network down');
    return { ok: out.status < 400, status: out.status, json: async () => out.body };
  };
  fn.calls = calls;
  return fn;
}

const me = (over = {}) => ({ playerId: 'p-1', kind: 'test', label: 'Tester A', nickname: null, streak: { current: 0, best: 0, lastDay: null }, bests: [], ...over });

test('config: shipped API address; host and developer overrides; trailing slash trimmed', () => {
  assert.ok(API_URL === '' || /^https:\/\/[^/]+$/.test(API_URL), 'empty (offline) or an https origin with no path');
  assert.equal(apiUrl({}, null), API_URL);
  assert.equal(apiUrl({ SortRight: { apiUrl: '' } }, null), '', 'a host can switch online features off');
  assert.equal(apiUrl({ SortRight: { apiUrl: `${BASE}/` } }, null), BASE);
  const store = memoryStore();
  store.setItem('sortright.apiUrl', 'http://localhost:8787');
  assert.equal(apiUrl({}, store), 'http://localhost:8787');
  assert.equal(apiUrl({ SortRight: { apiUrl: BASE } }, store), BASE, 'host wins');
  const blocked = { getItem() { throw new Error('blocked'); } };
  assert.equal(apiUrl({}, blocked), API_URL);
});

test('with no API configured nothing is requested', async () => {
  const fetchFn = fakeFetch({});
  const online = createOnline({ baseUrl: '', fetchFn, store: memoryStore(), host: {} });
  assert.equal(online.enabled, false);
  assert.equal(online.testAccountsAvailable, false);
  assert.deepEqual(await online.health(), { ok: false, reason: 'disabled' });
  assert.equal((await online.ensurePlayer()).ok, false);
  assert.equal((await online.signInWithCode(CODE)).reason, 'disabled');
  assert.equal(fetchFn.calls.length, 0);
});

test('requests time out instead of hanging, and never throw', async () => {
  const online = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({ 'GET /api/health': 'hang' }), store: memoryStore(), host: {}, timeoutMs: 30 });
  assert.deepEqual(await online.health(), { ok: false, reason: 'timeout' });
  const offline = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({}), store: memoryStore(), host: {} });
  assert.deepEqual(await offline.health(), { ok: false, reason: 'offline' });
});

test('sign in with a test code: checked with GET /me, saved only if valid', async () => {
  const store = memoryStore();
  const fetchFn = fakeFetch({ 'GET /api/players/me': (init) => (init.headers.Authorization === `Bearer ${CODE}` ? { status: 200, body: me() } : { status: 401, body: {} }) });
  const online = createOnline({ baseUrl: BASE, fetchFn, store, host: {} });
  assert.equal(online.testAccountsAvailable, true);

  const res = await online.signInWithCode(`  ${CODE}  `);
  assert.equal(res.ok, true);
  assert.equal(res.me.label, 'Tester A');
  assert.deepEqual(JSON.parse(store.getItem('sortright.player.v1')), { playerId: 'p-1', token: CODE });
  assert.equal((await online.me()).data.label, 'Tester A');

  online.signOut();
  assert.equal(store.getItem('sortright.player.v1'), null);
  assert.equal((await online.me()).reason, 'no_player');
});

test('a wrong or malformed code is not saved; offline is reported as offline', async () => {
  const store = memoryStore();
  const online = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({ 'GET /api/players/me': { status: 401, body: {} } }), store, host: {} });
  assert.deepEqual(await online.signInWithCode(CODE), { ok: false, reason: 'invalid' });
  assert.deepEqual(await online.signInWithCode('short'), { ok: false, reason: 'invalid' });
  assert.deepEqual(await online.signInWithCode('has spaces in the middle of it ok?'), { ok: false, reason: 'invalid' });
  assert.equal(store.getItem('sortright.player.v1'), null);

  const down = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({}), store, host: {} });
  assert.deepEqual(await down.signInWithCode(CODE), { ok: false, reason: 'offline' });
});

test('anonymous player: created once after a level; skipped when the host signs players in', async () => {
  const store = memoryStore();
  let created = 0;
  const fetchFn = fakeFetch({ 'POST /api/players': () => { created += 1; return { status: 201, body: { playerId: 'p-9', token: CODE } }; } });
  const online = createOnline({ baseUrl: BASE, fetchFn, store, host: {} });
  const first = await online.ensurePlayer();
  assert.deepEqual([first.ok, first.created], [true, true]);
  const again = await online.ensurePlayer();
  assert.deepEqual([again.ok, again.created], [true, false]);
  assert.equal(created, 1);
  assert.deepEqual(online.loadPlayer(), { playerId: 'p-9', token: CODE });

  const hosted = createOnline({ baseUrl: BASE, fetchFn, store: memoryStore(), host: { SortRight: { hostToken: 'from-partner' } } });
  assert.equal(hosted.testAccountsAvailable, false);
  assert.equal((await hosted.ensurePlayer()).ok, false);
  assert.equal(created, 1);
});

test('sign-in links: the code is read only from #signin=…', () => {
  assert.equal(signInCodeFromHash(`#signin=${CODE}`), CODE);
  assert.equal(signInCodeFromHash(''), null);
  assert.equal(signInCodeFromHash(undefined), null);
  assert.equal(signInCodeFromHash('#signin=short'), null);
  assert.equal(signInCodeFromHash(`#signin=${CODE}&x=1`), null);
  assert.equal(signInCodeFromHash(`#other=${CODE}`), null);
  assert.equal(signInCodeFromHash(`?signin=${CODE}`), null, 'never from the query string, which servers see');
});

test('blocked or corrupt storage never breaks anything', async () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  const online = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({ 'GET /api/players/me': { status: 200, body: me() } }), store: blocked, host: {} });
  assert.equal(online.loadPlayer(), null);
  assert.equal((await online.signInWithCode(CODE)).ok, true, 'still signs in for this visit');
  online.signOut();

  const corrupt = memoryStore();
  corrupt.setItem('sortright.player.v1', '{oops');
  assert.equal(createOnline({ baseUrl: BASE, fetchFn: fakeFetch({}), store: corrupt, host: {} }).loadPlayer(), null);
});
