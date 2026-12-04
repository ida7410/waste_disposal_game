// O4: nickname rules, PATCH and DELETE /api/players/me. In-memory db; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer } from '../api/_lib/players.js';
import { checkNickname, hasBlockedWord } from '../api/_lib/nickname.js';
import { submitRun } from '../api/_lib/results.js';
import { handle } from '../api/_lib/http.js';
import { readConfig } from '../api/_lib/config.js';
import { meRoute } from '../api/_lib/routes.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-04T17:00:00Z');
const METHODS = { methods: ['GET', 'PATCH', 'DELETE'] };

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const { playerId, token } = await createAnonymousPlayer(db, { now: NOW, ipHash: 'x' });
  const deps = { config: readConfig({}), getDb: async () => db, now: () => NOW, log: () => {} };
  const me = (method, body) => handle(meRoute, { method, headers: { authorization: `Bearer ${token}` }, body: body ?? null }, deps, METHODS);
  return { db, playerId, token, me };
}

async function playLevel1(db, playerId) {
  const player = await db.collection('players').findOne({ _id: playerId });
  const answers = data.items.filter((it) => it.level === 1).map((it) => ({ itemId: it.id, ms: 900, bin: it.bin }));
  return submitRun(db, player, { runId: randomUUID(), mode: 'quick-sort', level: 1, dataVersion: data.version, answers }, NOW);
}

test('nickname rules: 3-16 letters, digits, space, _ or -, trimmed', () => {
  assert.equal(checkNickname('  Green Sorter_7 '), 'Green Sorter_7');
  assert.equal(checkNickname('abc'), 'abc');
  assert.equal(checkNickname('a'.repeat(16)), 'a'.repeat(16));
  for (const bad of ['ab', 'a'.repeat(17), 'emoji 😀', '<b>hi</b>', 'semi;colon', 42]) {
    assert.throws(() => checkNickname(bad), (e) => e.status === 400 && e.code === 'invalid_nickname', String(bad));
  }
  assert.equal(checkNickname(null), null, 'null clears');
  assert.equal(checkNickname('   '), null, 'blank clears');
});

test('blocked words: caught through case, spaces, _ and -, and number swaps', () => {
  for (const name of ['FUCK', 'f u_c-k', 'sh1t head', 'B1tch', 'n4zi fan']) {
    assert.equal(hasBlockedWord(name), true, name);
    assert.throws(() => checkNickname(name), (e) => e.code === 'invalid_nickname', name);
  }
  for (const name of ['Mia', 'Dickson', 'Hancock', 'Cockburn', 'Sussex']) {
    assert.equal(hasBlockedWord(name), false, `real name blocked: ${name}`);
  }
});

test('PATCH /me sets and clears the nickname; GET shows it', async () => {
  const { me } = await setup();
  let res = await me('PATCH', { nickname: ' Bin Boss ' });
  assert.equal(res.status, 200);
  assert.equal(res.body.nickname, 'Bin Boss');
  assert.equal((await me('GET')).body.nickname, 'Bin Boss');
  res = await me('PATCH', { nickname: null });
  assert.equal(res.body.nickname, null);
  res = await me('PATCH', { nickname: 'x' });
  assert.deepEqual([res.status, res.body.error.code], [400, 'invalid_nickname']);
  res = await me('PATCH', {});
  assert.deepEqual([res.status, res.body.error.code], [400, 'invalid_body']);
});

test('a new nickname also updates the player’s saved bests (leaderboards read it there)', async () => {
  const { db, playerId, me } = await setup();
  await playLevel1(db, playerId);
  await me('PATCH', { nickname: 'Bin Boss' });
  const [best] = db.collection('bests')._all();
  assert.equal(best.nickname, 'Bin Boss');
});

test('DELETE /me removes the player, their results and bests; the token stops working', async () => {
  const { db, playerId, me } = await setup();
  await playLevel1(db, playerId);
  const other = await createAnonymousPlayer(db, { now: NOW, ipHash: 'y' });
  const res = await me('DELETE');
  assert.deepEqual([res.status, res.body], [200, { deleted: true }]);
  assert.equal(await db.collection('players').findOne({ _id: playerId }), null);
  assert.equal(db.collection('results')._all().filter((r) => r.playerId === playerId).length, 0);
  assert.equal(db.collection('bests')._all().filter((b) => b.playerId === playerId).length, 0);
  assert.ok(await db.collection('players').findOne({ _id: other.playerId }), 'other players untouched');
  assert.equal((await me('GET')).status, 401);
});

test('/me only answers GET, PATCH and DELETE', async () => {
  const { me } = await setup();
  const res = await me('POST', {});
  assert.equal(res.status, 405);
  assert.equal(res.headers.Allow, 'GET, PATCH, DELETE');
});
