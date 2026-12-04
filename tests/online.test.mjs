// js/config.js and js/online.js: same-site API by default, anonymous players
// with a group tag, saving results with a few in-memory retries. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { API_URL, apiUrl } from '../js/config.js';
import { createOnline, newRunId, RETRY_DELAYS_MS } from '../js/online.js';
import { serverResultText, rankText } from '../js/text.js';

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

function memoryStore() {
  const map = new Map();
  return {
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}

// routes: { 'POST /api/results': (init) => ({ status, body }) | 'hang' | undefined (no connection) }
function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const route = routes[`${init.method} ${url}`];
    const out = typeof route === 'function' ? route(init) : route;
    if (out === 'hang') return new Promise((_, reject) => init.signal.addEventListener('abort', () => reject(new Error('aborted'))));
    if (out === undefined) throw new Error('network down');
    return { ok: out.status < 400, status: out.status, json: async () => out.body };
  };
  fn.calls = calls;
  return fn;
}

const noWait = async () => {};
const withPlayer = () => {
  const store = memoryStore();
  store.setItem('sortright.player.v1', JSON.stringify({ playerId: 'p-1', token: TOKEN }));
  return store;
};
const online = (routes, over = {}) => {
  const fetchFn = fakeFetch(routes);
  return { fetchFn, o: createOnline({ baseUrl: '', fetchFn, store: memoryStore(), host: {}, wait: noWait, ...over }) };
};
const RUN = { runId: '00000000-0000-4000-8000-000000000001', mode: 'quick-sort', level: 1, dataVersion: '0.2.0', answers: [] };

test('config: the same website by default; a host can point elsewhere or switch it off', () => {
  assert.equal(API_URL, '');
  assert.equal(apiUrl({}), '');
  assert.equal(apiUrl(undefined), '');
  assert.equal(apiUrl({ SortRight: { apiUrl: 'https://api.partner.test/' } }), 'https://api.partner.test');
  assert.equal(apiUrl({ SortRight: { apiUrl: null } }), null);
  assert.equal(apiUrl({ SortRight: { apiUrl: false } }), null);
});

test('requests go to the /api of this website, time out instead of hanging, and never throw', async () => {
  const { fetchFn, o } = online({ 'GET /api/health': { status: 200, body: { ok: true } } });
  assert.equal((await o.health()).ok, true);
  assert.equal(fetchFn.calls[0].url, '/api/health');
  const slow = online({ 'GET /api/health': 'hang' }, { timeoutMs: 20 }).o;
  assert.deepEqual(await slow.health(), { ok: false, reason: 'timeout' });
  assert.deepEqual(await online({}).o.health(), { ok: false, reason: 'offline' });
});

test('switched off (or the host signs players in): nothing is requested', async () => {
  for (const over of [{ baseUrl: null }, { host: { SortRight: { hostToken: 'x' } } }]) {
    const { fetchFn, o } = online({}, over);
    assert.equal(o.enabled, false);
    assert.equal((await o.ensurePlayer({ group: 'venue-a' })).ok, false);
    assert.deepEqual(await o.submitRun(RUN), { ok: false, reason: 'disabled' });
    assert.equal(fetchFn.calls.length, 0);
  }
});

test('anonymous player: made once per device, with the group from the QR link', async () => {
  const store = memoryStore();
  let made = 0;
  const fetchFn = fakeFetch({ 'POST /api/players': () => { made += 1; return { status: 201, body: { playerId: 'p-9', token: TOKEN } }; } });
  const o = createOnline({ baseUrl: '', fetchFn, store, host: {} });
  const first = await o.ensurePlayer({ group: ' Venue-A ' });
  assert.deepEqual([first.ok, first.created], [true, true]);
  assert.deepEqual(JSON.parse(fetchFn.calls[0].init.body), { group: 'venue-a' });
  const again = await o.ensurePlayer({ group: 'other' });
  assert.deepEqual([again.ok, again.created], [true, false]);
  assert.equal(made, 1, 'a second scan on the same device keeps its player');
  assert.deepEqual(o.loadPlayer(), { playerId: 'p-9', token: TOKEN });

  const bad = online({ 'POST /api/players': { status: 201, body: { playerId: 'p', token: TOKEN } } });
  await bad.o.ensurePlayer({ group: '<script>' });
  assert.deepEqual(JSON.parse(bad.fetchFn.calls[0].init.body), { group: null });
});

test('saving a result: sent with the token; the server answer comes back', async () => {
  const fetchFn = fakeFetch({ 'POST /api/results': (init) => ({ status: init.headers.Authorization === `Bearer ${TOKEN}` ? 200 : 401, body: { score: 80 } }) });
  const o = createOnline({ baseUrl: '', fetchFn, store: withPlayer(), host: {}, wait: noWait });
  assert.deepEqual(await o.submitRun(RUN), { ok: true, data: { score: 80 } });
  assert.equal(JSON.parse(fetchFn.calls[0].init.body).runId, RUN.runId);
});

test('saving a result: up to two retries for network or server trouble, then gives up', async () => {
  let tries = 0;
  const waits = [];
  const fetchFn = fakeFetch({ 'POST /api/results': () => { tries += 1; return tries < 3 ? { status: 503, body: {} } : { status: 200, body: { score: 50 } }; } });
  const o = createOnline({ baseUrl: '', fetchFn, store: withPlayer(), host: {}, wait: async (ms) => waits.push(ms) });
  assert.equal((await o.submitRun(RUN)).ok, true);
  assert.equal(tries, 3);
  assert.deepEqual(waits, RETRY_DELAYS_MS);

  const down = online({}, { store: withPlayer() }).o;
  assert.deepEqual(await down.submitRun(RUN), { ok: false, code: 'offline' });
});

test('saving a result: answers that will never work are not retried', async () => {
  let tries = 0;
  const fetchFn = fakeFetch({ 'POST /api/results': () => { tries += 1; return { status: 409, body: { error: { code: 'stale_data' } } }; } });
  const o = createOnline({ baseUrl: '', fetchFn, store: withPlayer(), host: {}, wait: noWait });
  assert.deepEqual(await o.submitRun(RUN), { ok: false, code: 'stale_data' });
  assert.equal(tries, 1);
});

test('a token the server does not know gets one fresh anonymous player', async () => {
  const NEW = 'NEWTOKENNEWTOKENNEWTOKEN123';
  const fetchFn = fakeFetch({
    'POST /api/results': (init) => (init.headers.Authorization === `Bearer ${NEW}` ? { status: 200, body: {} } : { status: 401, body: {} }),
    'POST /api/players': { status: 201, body: { playerId: 'p-2', token: NEW } },
  });
  const o = createOnline({ baseUrl: '', fetchFn, store: withPlayer(), host: {}, wait: noWait });
  assert.equal((await o.submitRun(RUN)).ok, true);
  assert.equal(o.loadPlayer().playerId, 'p-2');
});

test('blocked or corrupt storage never breaks anything', async () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); }, removeItem() { throw new Error('blocked'); } };
  const o = createOnline({ baseUrl: '', fetchFn: fakeFetch({ 'POST /api/players': { status: 201, body: { playerId: 'p', token: TOKEN } } }), store: blocked, host: {} });
  assert.equal(o.loadPlayer(), null);
  assert.equal((await o.ensurePlayer()).ok, true);
  const corrupt = memoryStore();
  corrupt.setItem('sortright.player.v1', '{oops');
  assert.equal(createOnline({ baseUrl: '', fetchFn: fakeFetch({}), store: corrupt, host: {} }).loadPlayer(), null);
});

test('run ids are UUIDs', () => {
  assert.match(newRunId(), /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
  assert.notEqual(newRunId(), newRunId());
});

test('summary line for the server result', () => {
  assert.equal(serverResultText({ pending: true }), 'Saving your result online…');
  assert.equal(serverResultText({ ok: true, data: { streak: { current: 3 }, best: { isNew: true } } }), 'Saved online. Daily streak: 3 days. New best!');
  assert.equal(serverResultText({ ok: true, data: { streak: { current: 1 }, best: { isNew: false } } }), 'Saved online. Daily streak: 1 day.');
  assert.equal(serverResultText({ ok: false, code: 'offline' }), 'Couldn’t save online.');
  assert.equal(serverResultText({ ok: false, reason: 'disabled' }), '');
});

// ---- General leaderboards and ranks (SPEC.md 14.7) ----

test('leaderboard: asks for a board and period; makes no player; a stored token only adds "me"', async () => {
  const url = 'GET /api/leaderboard?board=points&period=week&limit=20';
  const body = { board: 'points', period: 'week', entries: [], me: null };
  const fetchFn = fakeFetch({ [url]: { status: 200, body } });
  const o = createOnline({ baseUrl: '', fetchFn, store: memoryStore(), host: {} });
  assert.deepEqual(await o.leaderboard({ board: 'points', period: 'week' }), { ok: true, status: 200, data: body });
  assert.equal(fetchFn.calls.length, 1, 'no POST /api/players');
  assert.equal(fetchFn.calls[0].init.headers.Authorization, undefined);

  const fetchWithToken = fakeFetch({ [url]: { status: 200, body } });
  const withToken = createOnline({ baseUrl: '', fetchFn: fetchWithToken, store: withPlayer(), host: {} });
  await withToken.leaderboard({ board: 'points', period: 'week' });
  assert.equal(fetchWithToken.calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
});

test('leaderboard: switched off means no request at all', async () => {
  const { fetchFn, o } = online({}, { baseUrl: null });
  assert.deepEqual(await o.leaderboard({ board: 'streaks' }), { ok: false, reason: 'disabled' });
  assert.equal(fetchFn.calls.length, 0);
});

test('the summary line adds the places of this player: points this week and all time, and the streak board', () => {
  const rank = { points: { week: { rank: 2, points: 90 }, all: { rank: 4, points: 120 } }, streak: { rank: 3, current: 1, best: 1 } };
  assert.equal(
    serverResultText({ ok: true, data: { streak: { current: 1 }, best: { isNew: false }, rank } }),
    'Saved online. Daily streak: 1 day. You’re #2 this week for points, #4 all time for points, #3 on the streak board.',
  );
  assert.equal(rankText(undefined), '');
  assert.equal(rankText({ points: { week: null, all: { rank: 1 } }, streak: null }), ' You’re #1 all time for points.');
});
