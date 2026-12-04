// js/config.js and js/online.js (O2): offline first, timeouts, test-code sign-in,
// anonymous players. Fake fetch and storage only; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_URL, apiUrl } from '../js/config.js';
import { serverResultText } from '../js/text.js';
import { createOnline, signInCodeFromHash, newRunId } from '../js/online.js';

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

// ---- O3: submitting results and the outbox ----

const RUN = (n = 1) => ({ runId: `00000000-0000-4000-8000-00000000000${n}`, mode: 'quick-sort', level: 1, dataVersion: '0.2.0', answers: [] });
const signedIn = () => {
  const store = memoryStore();
  store.setItem('sortright.player.v1', JSON.stringify({ playerId: 'p-1', token: CODE }));
  return store;
};
const outbox = (store) => JSON.parse(store.getItem('sortright.outbox.v1') ?? '[]');

test('submitRun: sent with the player token; the server result comes back', async () => {
  const store = signedIn();
  const fetchFn = fakeFetch({ 'POST /api/results': (init) => ({ status: init.headers.Authorization === `Bearer ${CODE}` ? 200 : 401, body: { score: 80, rank: { week: 1, all: 2 } } }) });
  const online = createOnline({ baseUrl: BASE, fetchFn, store, host: {} });
  const res = await online.submitRun(RUN());
  assert.deepEqual([res.ok, res.data.score], [true, 80]);
  assert.equal(JSON.parse(fetchFn.calls[0].init.body).runId, RUN().runId);
  assert.equal(outbox(store).length, 0);
});

test('submitRun: no connection, timeouts, 5xx and 429 go to the outbox; other 4xx are dropped', async () => {
  for (const [route, kept] of [[undefined, true], ['hang', true], [{ status: 503, body: {} }, true], [{ status: 429, body: {} }, true],
    [{ status: 409, body: { error: { code: 'stale_data' } } }, false], [{ status: 422, body: { error: { code: 'invalid_run' } } }, false]]) {
    const store = signedIn();
    const online = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({ 'POST /api/results': route }), store, host: {}, timeoutMs: 20 });
    const res = await online.submitRun(RUN());
    assert.equal(res.ok, false);
    assert.equal(Boolean(res.queued), kept, JSON.stringify(route));
    assert.equal(outbox(store).length, kept ? 1 : 0);
    if (!kept) assert.equal(res.code, route.body.error.code);
  }
});

test('outbox: at most 20 runs, oldest dropped, same runId kept once', async () => {
  const store = signedIn();
  const online = createOnline({ baseUrl: BASE, fetchFn: fakeFetch({}), store, host: {} });
  for (let i = 0; i < 25; i++) await online.submitRun({ ...RUN(), runId: `run-${String(i).padStart(2, '0')}` });
  await online.submitRun({ ...RUN(), runId: 'run-24' });
  const ids = outbox(store).map((b) => b.runId);
  assert.equal(ids.length, 20);
  assert.equal(ids[0], 'run-05');
  assert.equal(ids.at(-1), 'run-24');
});

test('flushOutbox: sends oldest first, stops when the server is still down, drops hopeless runs', async () => {
  const store = signedIn();
  store.setItem('sortright.outbox.v1', JSON.stringify([RUN(1), RUN(2), RUN(3)]));
  let calls = 0;
  const flaky = fakeFetch({ 'POST /api/results': (init) => {
    calls += 1;
    const id = JSON.parse(init.body).runId;
    if (id.endsWith('1')) return { status: 200, body: {} };
    if (id.endsWith('2')) return { status: 422, body: { error: { code: 'invalid_run' } } };
    return { status: 503, body: {} };
  } });
  const online = createOnline({ baseUrl: BASE, fetchFn: flaky, store, host: {} });
  const r = await online.flushOutbox();
  assert.deepEqual(r, { sent: 1, left: 1 });
  assert.deepEqual(outbox(store).map((b) => b.runId), [RUN(3).runId]);
  assert.equal(calls, 3);
});

test('a rejected token (e.g. revoked test code) gets one fresh anonymous player', async () => {
  const store = signedIn();
  const fetchFn = fakeFetch({
    'POST /api/results': (init) => (init.headers.Authorization === 'Bearer NEWTOKENNEWTOKENNEWTOKEN123'
      ? { status: 200, body: { score: 10 } } : { status: 401, body: {} }),
    'POST /api/players': { status: 201, body: { playerId: 'p-2', token: 'NEWTOKENNEWTOKENNEWTOKEN123' } },
  });
  const online = createOnline({ baseUrl: BASE, fetchFn, store, host: {} });
  const res = await online.submitRun(RUN());
  assert.equal(res.ok, true);
  assert.equal(online.loadPlayer().playerId, 'p-2');
});

test('no API, or the host signs players in: results are neither sent nor queued', async () => {
  for (const opts of [{ baseUrl: '' }, { baseUrl: BASE, host: { SortRight: { hostToken: 'x' } } }]) {
    const store = signedIn();
    const fetchFn = fakeFetch({});
    const online = createOnline({ host: {}, ...opts, fetchFn, store });
    assert.deepEqual(await online.submitRun(RUN()), { ok: false, reason: 'disabled' });
    assert.equal(outbox(store).length, 0);
    assert.equal(fetchFn.calls.length, 0);
  }
});

test('run ids are UUIDs', () => {
  assert.match(newRunId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(newRunId(), newRunId());
});

test('summary line for the server result', () => {
  assert.equal(serverResultText({ pending: true }), 'Saving your result online…');
  assert.equal(serverResultText({ ok: true, data: { rank: { week: 2, all: 5 }, streak: { current: 3 }, best: { isNew: true } } }),
    'Saved online. Your rank: #2 this week, #5 all time. Online streak: 3 days. New best!');
  assert.equal(serverResultText({ ok: true, data: { rank: { week: null, all: null }, streak: { current: 1 }, best: { isNew: false } } }),
    'Saved online (test account: not ranked). Online streak: 1 day.');
  assert.ok(serverResultText({ ok: false, queued: true }).startsWith('Saved on this device'));
  assert.ok(serverResultText({ ok: false, dropped: true, code: 'stale_data' }).includes('Reload'));
  assert.equal(serverResultText({ ok: false, reason: 'disabled' }), '');
});
