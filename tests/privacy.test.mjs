// O4 on the device: the privacy note's OK, clearing this device's data,
// and online.js setNickname / deleteMe. No DOM, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createConsent, clearLocalData, PRIVACY_KEY, PRIVACY_NOTE } from '../js/privacy.js';
import { createOnline } from '../js/online.js';
import { nicknameLine } from '../js/text.js';

const TOKEN = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQ';

// Like localStorage, including length and key(i).
function memoryStore(entries = {}) {
  const map = new Map(Object.entries(entries));
  return {
    get length() { return map.size; },
    key: (i) => [...map.keys()][i] ?? null,
    getItem: (k) => map.get(k) ?? null,
    setItem: (k, v) => map.set(k, String(v)),
    removeItem: (k) => map.delete(k),
    map,
  };
}
const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };

function fakeFetch(routes) {
  const calls = [];
  const fn = async (url, init) => {
    calls.push({ url, init });
    const out = routes[`${init.method} ${url}`];
    if (out === undefined) throw new Error('network down');
    return { ok: out.status < 400, status: out.status, json: async () => out.body };
  };
  fn.calls = calls;
  return fn;
}
const withPlayer = () => memoryStore({ 'sortright.player.v1': JSON.stringify({ playerId: 'p-1', token: TOKEN }) });

test('privacy note text matches SPEC.md 14.8', () => {
  assert.match(PRIVACY_NOTE, /random player ID/);
  assert.match(PRIVACY_NOTE, /No email or real name/);
});

test('OK on the privacy note is remembered; blocked storage still allows it for this visit', () => {
  const store = memoryStore();
  const c = createConsent(store);
  assert.equal(c.given(), false);
  c.give();
  assert.equal(c.given(), true);
  assert.equal(store.getItem(PRIVACY_KEY), 'ok');
  assert.equal(createConsent(store).given(), true, 'next visit');

  const b = createConsent(blocked);
  assert.equal(b.given(), false);
  b.give();
  assert.equal(b.given(), true);
  assert.equal(createConsent(null).given(), false);
});

test('clearing the device removes every sortright.* key and nothing else', () => {
  const store = memoryStore({
    'sortright.player.v1': '{}', 'sortright.progress.v2': '{}', [PRIVACY_KEY]: 'ok', 'other.app': 'keep',
  });
  clearLocalData(store);
  assert.deepEqual([...store.map.keys()], ['other.app']);
  assert.doesNotThrow(() => clearLocalData(blocked));
  assert.doesNotThrow(() => clearLocalData(null));
});

test('setNickname sends PATCH /api/players/me with the token', async () => {
  const fetchFn = fakeFetch({ 'PATCH /api/players/me': { status: 200, body: { nickname: 'Bin Boss' } } });
  const o = createOnline({ baseUrl: '', fetchFn, store: withPlayer(), host: {} });
  const res = await o.setNickname('Bin Boss');
  assert.equal(res.ok, true);
  assert.deepEqual(JSON.parse(fetchFn.calls[0].init.body), { nickname: 'Bin Boss' });
  assert.equal(fetchFn.calls[0].init.headers.Authorization, `Bearer ${TOKEN}`);
  const none = createOnline({ baseUrl: '', fetchFn, store: memoryStore(), host: {} });
  assert.deepEqual(await none.setNickname('x'), { ok: false, reason: 'offline' }, 'no player and no connection');
});

test('deleteMe forgets the player only once the server has deleted it', async () => {
  const down = withPlayer();
  const offline = createOnline({ baseUrl: '', fetchFn: fakeFetch({}), store: down, host: {} });
  assert.equal((await offline.deleteMe()).ok, false);
  assert.ok(offline.loadPlayer(), 'kept so the player can try again');

  for (const status of [200, 401]) {
    const store = withPlayer();
    const fetchFn = fakeFetch({ 'DELETE /api/players/me': { status, body: {} } });
    const o = createOnline({ baseUrl: '', fetchFn, store, host: {} });
    assert.deepEqual(await o.deleteMe(), { ok: true }, String(status));
    assert.equal(o.loadPlayer(), null);
  }
  const off = createOnline({ baseUrl: null, fetchFn: fakeFetch({}), store: withPlayer(), host: {} });
  assert.deepEqual(await off.deleteMe(), { ok: false, reason: 'disabled' });
});

test('profile nickname line', () => {
  assert.equal(nicknameLine('Bin Boss'), 'Nickname: Bin Boss');
  assert.match(nicknameLine(null), /No nickname yet/);
});

test('two callers at once (boot and the nickname pop-up) make only one player', async () => {
  let made = 0;
  const fetchFn = async () => {
    made += 1;
    await new Promise((r) => setTimeout(r, 10));
    return { ok: true, status: 201, json: async () => ({ playerId: 'p-1', token: TOKEN }) };
  };
  const o = createOnline({ baseUrl: '', fetchFn, store: memoryStore(), host: {} });
  const [a, b] = await Promise.all([o.ensurePlayer({ group: 'venue-a' }), o.ensurePlayer()]);
  assert.equal(made, 1);
  assert.equal(a.player.playerId, b.player.playerId);

  // Storage blocked: the player is still kept for this visit.
  const blockedO = createOnline({ baseUrl: '', fetchFn, store: blocked, host: {} });
  await blockedO.ensurePlayer();
  const before = made;
  assert.equal((await blockedO.ensurePlayer()).created, false);
  assert.equal(made, before);
});

test('a token the server no longer knows (database reset): profile calls make a fresh player and retry once', async () => {
  const NEW = 'NEWNEWNEWNEWNEWNEWNEWNEWNEWNEWNEWNEWNEWNEWN';
  const posts = [];
  const fetchFn = async (url, init) => {
    const auth = init.headers.Authorization;
    if (init.method === 'POST' && url === '/api/players') {
      posts.push(JSON.parse(init.body));
      return { ok: true, status: 201, json: async () => ({ playerId: 'p-2', token: NEW }) };
    }
    const known = auth === `Bearer ${NEW}`;
    return { ok: known, status: known ? 200 : 401, json: async () => (known ? { playerId: 'p-2', nickname: 'Bin Boss' } : {}) };
  };
  const store = withPlayer(); // holds the old, now unknown token
  const o = createOnline({ baseUrl: '', fetchFn, store, host: {} });
  await o.ensurePlayer({ group: 'venue-a' }); // boot: the stored player is used as is
  const res = await o.setNickname('Bin Boss');
  assert.equal(res.ok, true);
  assert.equal(o.loadPlayer().token, NEW);
  assert.deepEqual(posts, [{ group: 'venue-a' }], 'one new player, keeping the QR group');
  assert.equal((await o.me()).ok, true);
  assert.equal(posts.length, 1, 'no more players made');
});
