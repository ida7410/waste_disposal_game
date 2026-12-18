// API (O2): http plumbing, CORS, auth, players, routes. No network, no database:
// routes run against api/_lib/memory-db.js (SPEC.md 14.11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { handle, ApiError, redact, MAX_BODY_BYTES } from '../api/_lib/http.js';
import { readConfig } from '../api/_lib/config.js';
import { newToken, hashToken, hashIp, bearerToken, requirePlayer } from '../api/_lib/auth.js';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { LAYOUT } from '../api/_lib/game-data.js';
import { createAnonymousPlayer, NEW_PLAYERS_PER_IP_PER_HOUR } from '../api/_lib/players.js';
import { cleanGroup, groupFromSearch } from '../js/group.js';
import { healthRoute, createPlayerRoute, meRoute, DATA_VERSION } from '../api/_lib/routes.js';
import { readFileSync } from 'node:fs';

const ORIGIN = 'https://ida7410.github.io';
const NOW = new Date('2026-12-03T17:00:00Z'); // noon in Toronto

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const logs = [];
  const deps = {
    config: readConfig({ ALLOWED_ORIGINS: `${ORIGIN}, http://localhost:8000/` }),
    getDb: async () => db,
    now: () => NOW,
    log: (m) => logs.push(m),
  };
  return { db, deps, logs };
}

const req = (over = {}) => ({ method: 'GET', headers: {}, body: null, ip: '203.0.113.7', ...over });
const call = (route, methods, r, deps) => handle(route, r, deps, { methods });

// ---- config ----

test('config: defaults and origin list', () => {
  const c = readConfig({ ALLOWED_ORIGINS: ' https://a.test/ ,http://localhost:8000,, ' });
  assert.equal(c.dbName, 'sortright');
  assert.equal(c.mongoUri, '');
  assert.deepEqual(c.allowedOrigins, ['https://a.test', 'http://localhost:8000']);
  assert.equal(readConfig({ DB_NAME: 'other' }).dbName, 'other');
  assert.deepEqual(readConfig({}).allowedOrigins, []);
});

// ---- CORS, methods, bodies, errors ----

test('CORS: listed origin gets headers; unknown origin is rejected; no Origin is allowed', async () => {
  const { deps } = await setup();
  const ok = await call(healthRoute, ['GET'], req({ headers: { origin: ORIGIN } }), deps);
  assert.equal(ok.status, 200);
  assert.equal(ok.headers['Access-Control-Allow-Origin'], ORIGIN);
  const local = await call(healthRoute, ['GET'], req({ headers: { origin: 'http://localhost:8000' } }), deps);
  assert.equal(local.status, 200, 'trailing slash in ALLOWED_ORIGINS is ignored');

  const bad = await call(healthRoute, ['GET'], req({ headers: { origin: 'https://evil.test' } }), deps);
  assert.equal(bad.status, 403);
  assert.equal(bad.body.error.code, 'cors_forbidden');
  assert.equal(bad.headers['Access-Control-Allow-Origin'], undefined);

  const noOrigin = await call(healthRoute, ['GET'], req(), deps);
  assert.equal(noOrigin.status, 200);
  assert.equal(noOrigin.headers['Access-Control-Allow-Origin'], undefined);
});

test('CORS: the API\'s own website is allowed without being listed; look-alikes are not', async () => {
  const { deps } = await setup();
  const site = 'https://sortify-capstone.vercel.app';
  const own = await call(createPlayerRoute, ['POST'], req({ method: 'POST', body: {}, headers: { origin: site, host: 'sortify-capstone.vercel.app' } }), deps);
  assert.equal(own.status, 201);
  assert.equal(own.headers['Access-Control-Allow-Origin'], site);
  const viaProxy = await call(healthRoute, ['GET'], req({ headers: { origin: site, host: 'internal', 'x-forwarded-host': 'sortify-capstone.vercel.app' } }), deps);
  assert.equal(viaProxy.status, 200);
  for (const origin of ['https://sortify-capstone.vercel.app.evil.test', 'http://sortify-capstone.vercel.app:8080', 'not a url']) {
    const res = await call(healthRoute, ['GET'], req({ headers: { origin, host: 'sortify-capstone.vercel.app' } }), deps);
    assert.equal(res.status, 403, origin);
  }
});

test('preflight: OPTIONS answers 204 with allowed methods and headers', async () => {
  const { deps } = await setup();
  const res = await call(meRoute, ['GET'], req({ method: 'OPTIONS', headers: { origin: ORIGIN } }), deps);
  assert.equal(res.status, 204);
  assert.equal(res.headers['Access-Control-Allow-Methods'], 'GET, OPTIONS');
  assert.equal(res.headers['Access-Control-Allow-Headers'], 'Authorization, Content-Type');
  assert.equal(res.body, null);
});

test('wrong method 405, bad JSON 400, big body 413, all in the error format', async () => {
  const { deps } = await setup();
  const wrong = await call(healthRoute, ['GET'], req({ method: 'POST' }), deps);
  assert.equal(wrong.status, 405);
  assert.equal(wrong.headers.Allow, 'GET');
  assert.deepEqual(Object.keys(wrong.body.error).sort(), ['code', 'message']);
  assert.equal((await call(createPlayerRoute, ['POST'], req({ method: 'POST', bodyError: true }), deps)).status, 400);
  assert.equal((await call(createPlayerRoute, ['POST'], req({ method: 'POST', bodyTooLarge: true }), deps)).status, 413);
  assert.equal(MAX_BODY_BYTES, 32 * 1024);
});

test('unexpected errors: generic 500, and the log never holds secrets', async () => {
  const { deps, logs } = await setup();
  const boom = async () => {
    throw new Error('connect failed mongodb+srv://user:p4ss@cluster0.example.net/x with Bearer abcdefghijklmnopqrstuvwxyz123');
  };
  const res = await call(boom, ['GET'], req(), deps);
  assert.equal(res.status, 500);
  assert.equal(res.body.error.code, 'internal');
  assert.ok(!JSON.stringify(res.body).includes('p4ss'));
  assert.equal(logs.length, 1);
  assert.ok(!logs[0].includes('p4ss') && !logs[0].includes('abcdefghijklmnop'), logs[0]);
  assert.equal(redact('Bearer xyz.abc'), 'Bearer [redacted]');

  const typed = await call(async () => { throw new ApiError(418, 'teapot', 'Short and stout.'); }, ['GET'], req(), deps);
  assert.deepEqual([typed.status, typed.body.error.code], [418, 'teapot']);
});

// ---- health ----

test('health: ok with the data version; database problems are 503', async () => {
  const { deps } = await setup();
  const res = await call(healthRoute, ['GET'], req(), deps);
  assert.deepEqual(res.body, { ok: true, name: 'Sortify', dataVersion: DATA_VERSION });
  const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
  assert.equal(DATA_VERSION, items.version);

  const down = await call(healthRoute, ['GET'], req(), { ...deps, getDb: async () => { throw new Error('ECONNREFUSED'); } });
  assert.equal(down.status, 503);
  assert.equal(down.body.error.code, 'db_unavailable');

  const notConfigured = await call(healthRoute, ['GET'], req(), {
    ...deps, getDb: async () => { throw new ApiError(503, 'not_configured', 'The database is not configured.'); },
  });
  assert.equal(notConfigured.body.error.code, 'not_configured');
});

// ---- tokens ----

test('tokens: 43 base64url characters; only the hash is ever compared', () => {
  const t = newToken();
  assert.match(t, /^[A-Za-z0-9_-]{43}$/);
  assert.notEqual(newToken(), t);
  assert.match(hashToken(t), /^[0-9a-f]{64}$/);
  assert.equal(hashToken(t), hashToken(t));
  assert.match(hashIp('203.0.113.7'), /^[0-9a-f]{32}$/);
  assert.notEqual(hashIp('203.0.113.7'), hashIp('203.0.113.8'));
});

test('bearer parsing accepts only a well-formed token', () => {
  const t = newToken();
  assert.equal(bearerToken({ authorization: `Bearer ${t}` }), t);
  assert.equal(bearerToken({ authorization: `bearer ${t}` }), t);
  assert.equal(bearerToken({}), null);
  assert.equal(bearerToken({ authorization: 'Bearer short' }), null);
  assert.equal(bearerToken({ authorization: `Basic ${t}` }), null);
  assert.equal(bearerToken({ authorization: `Bearer ${t} extra` }), null);
});

// ---- players ----

test('POST /api/players: returns the token once; stores only its hash', async () => {
  const { db, deps } = await setup();
  const res = await call(createPlayerRoute, ['POST'], req({ method: 'POST', body: {} }), deps);
  assert.equal(res.status, 201);
  const { playerId, token } = res.body;
  assert.match(playerId, /^[0-9a-f-]{36}$/);
  const [doc] = db.collection('players')._all();
  assert.equal(doc._id, playerId);
  assert.equal(doc.tokenHash, hashToken(token));
  assert.equal(doc.kind, 'anonymous');
  assert.ok(!JSON.stringify(doc).includes(token), 'token itself is not stored');
  assert.deepEqual(doc.streak, { current: 0, best: 0, lastDay: null });
});

test('new players: a whole venue on one Wi-Fi fits; only bulk creation is stopped', async () => {
  const { db } = await setup();
  assert.ok(NEW_PLAYERS_PER_IP_PER_HOUR >= 500, 'a busy venue shares one IP');
  const ipHash = hashIp('198.51.100.1');
  for (let i = 0; i < NEW_PLAYERS_PER_IP_PER_HOUR; i++) await createAnonymousPlayer(db, { now: NOW, ipHash });
  await assert.rejects(createAnonymousPlayer(db, { now: NOW, ipHash }), (e) => e.status === 429 && e.code === 'rate_limited');
  await createAnonymousPlayer(db, { now: NOW, ipHash: hashIp('198.51.100.2') }); // another IP is fine
  await createAnonymousPlayer(db, { now: new Date(NOW.getTime() + 60 * 60 * 1000), ipHash }); // next hour
  const limitDocs = db.collection('limits')._all();
  assert.ok(limitDocs.every((d) => !d._id.includes('198.51.100')), 'raw IPs are never stored');
  assert.ok(limitDocs.every((d) => d.expiresAt instanceof Date), 'limit counters expire (TTL index)');
});

test('duplicate token hashes are refused by the unique index', async () => {
  const { db } = await setup();
  await db.collection('players').insertOne({ _id: 'p1', tokenHash: 'h' });
  await assert.rejects(db.collection('players').insertOne({ _id: 'p2', tokenHash: 'h' }), (e) => e.code === 11000);
});

// ---- GET /api/players/me ----

test('GET /me: missing, malformed or unknown tokens are 401', async () => {
  const { deps } = await setup();
  for (const authorization of [undefined, 'Bearer nope', `Bearer ${newToken()}`]) {
    const res = await call(meRoute, ['GET'], req({ headers: authorization ? { authorization } : {} }), deps);
    assert.equal(res.status, 401, String(authorization));
    assert.equal(res.body.error.code, 'unauthorized');
  }
});

test('POST /api/players keeps a clean group tag from the QR link; GET /me returns it', async () => {
  const { db, deps } = await setup();
  const created = await call(createPlayerRoute, ['POST'], req({ method: 'POST', body: { group: '  Venue-A ' } }), deps);
  const res = await call(meRoute, ['GET'], req({ headers: { authorization: `Bearer ${created.body.token}` } }), deps);
  assert.deepEqual(res.body, {
    playerId: created.body.playerId, kind: 'anonymous', group: 'venue-a', nickname: null,
    streak: { current: 0, best: 0, lastDay: null }, bests: [],
    points: { balance: 0, today: 0, history: [] },
  });
  for (const group of ['', 'has space', '<script>', 'x'.repeat(40), 42, null]) {
    const r = await call(createPlayerRoute, ['POST'], req({ method: 'POST', body: { group } }), deps);
    const doc = await db.collection('players').findOne({ _id: r.body.playerId });
    assert.equal(doc.group, null, String(group));
  }
  const noBody = await call(createPlayerRoute, ['POST'], req({ method: 'POST', body: null }), deps);
  assert.equal(noBody.status, 201);
});

test('group tags: lower case, 1-32 of a-z, 0-9, -; read from ?group=', () => {
  assert.equal(cleanGroup('Venue-A'), 'venue-a');
  assert.equal(cleanGroup('-start'), null);
  assert.equal(cleanGroup('a'.repeat(32)), 'a'.repeat(32));
  assert.equal(cleanGroup('a'.repeat(33)), null);
  assert.equal(groupFromSearch('?group=School-7&x=1'), 'school-7');
  assert.equal(groupFromSearch('?x=1'), null);
  assert.equal(groupFromSearch(''), null);
});

test('GET /me: the streak uses the server\'s Toronto day and the "alive" rule', async () => {
  const { db, deps } = await setup();
  const { playerId, token } = await createAnonymousPlayer(db, { now: NOW, ipHash: 'x' });
  const auth = { authorization: `Bearer ${token}` };
  await db.collection('players').updateOne({ _id: playerId }, { $set: { streak: { current: 4, best: 6, lastDay: '2026-12-02' }, streakLayout: LAYOUT } });
  let res = await call(meRoute, ['GET'], req({ headers: auth }), deps);
  assert.deepEqual(res.body.streak, { current: 4, best: 6, lastDay: '2026-12-02' }, 'yesterday: alive');
  // 06:00 UTC on Dec 5 is 1 am in Toronto, Dec 5: three days after the last play.
  res = await call(meRoute, ['GET'], req({ headers: auth }), { ...deps, now: () => new Date('2026-12-05T06:00:00Z') });
  assert.deepEqual(res.body.streak, { current: 0, best: 6, lastDay: '2026-12-02' }, 'lapsed: shown as 0');
});

test('requirePlayer is the one auth check', async () => {
  const { db } = await setup();
  const { playerId, token } = await createAnonymousPlayer(db, { now: NOW, ipHash: 'x' });
  assert.equal((await requirePlayer(db, { authorization: `Bearer ${token}` }, NOW))._id, playerId);
  await assert.rejects(requirePlayer(db, {}, NOW), (e) => e.status === 401);
});
