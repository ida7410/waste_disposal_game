// GET /api/leaderboard (SPEC.md 14.7): general boards, points and streaks.
// Order, ties, week vs all time, nicknames, data layout, "me", query checks and
// the cache. In-memory db; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer } from '../api/_lib/players.js';
import { submitRun } from '../api/_lib/results.js';
import { leaderboardBody, parseQuery, CACHE_MS, MAX_LIMIT } from '../api/_lib/leaderboard.js';
import { handle } from '../api/_lib/http.js';
import { readConfig } from '../api/_lib/config.js';
import { leaderboardRoute, meRoute } from '../api/_lib/routes.js';
import { levelItemsFor } from '../js/levels.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-03T17:00:00Z'); // Thursday of 2026-W49 in Toronto
const DAY = 24 * 60 * 60 * 1000;
const METHODS = { methods: ['GET', 'PATCH', 'DELETE'] };
const deps = (db, now) => ({ config: readConfig({}), getDb: async () => db, now: () => now, log: () => {} });

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  return db;
}

// A player, with a nickname when given (through the same PATCH the app uses).
async function player(db, nickname = null) {
  const { playerId, token } = await createAnonymousPlayer(db, { now: NOW, ipHash: randomUUID() });
  if (nickname) {
    const res = await handle(meRoute, { method: 'PATCH', headers: { authorization: `Bearer ${token}` }, body: { nickname } }, deps(db, NOW), METHODS);
    assert.equal(res.status, 200, res.body?.error?.message);
  }
  return { playerId, token };
}

// Every item of a Which Bin? level right, or every item in the wrong bin (score 0).
function levelRun(level, good) {
  return levelItemsFor(data, 'quick-sort', level).map((it) => ({
    itemId: it.id, ms: 1500, bin: good ? it.bin : (it.bin === 'special' ? 'garbage' : 'special'),
  }));
}

async function run(db, p, when, { good = true, level = 1 } = {}) {
  const doc = await db.collection('players').findOne({ _id: p.playerId });
  const body = { runId: randomUUID(), mode: 'quick-sort', level, dataVersion: data.version, answers: levelRun(level, good) };
  return submitRun(db, doc, body, when);
}

const board = (db, over = {}, now = NOW, playerId = null) => leaderboardBody(db, { board: 'points', period: 'all', limit: 20, ...over }, { playerId, now });
const names = (b) => b.entries.map((e) => e.nickname);

test('points, all time: the sum of each level\'s best; ties go to whoever got there first', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  const ben = await player(db, 'Ben');
  const cat = await player(db, 'Cat');
  await run(db, ann, NOW, { level: 1 });
  await run(db, ann, new Date(NOW.getTime() + 1000), { level: 2 }); // Ann: two levels
  await run(db, ben, new Date(NOW.getTime() + 2000), { level: 1 });
  await run(db, cat, new Date(NOW.getTime() + 3000), { good: false });
  const b = await board(db);
  assert.deepEqual(names(b), ['Ann', 'Ben'], 'Cat scored 0 and is not listed');
  assert.ok(b.entries[0].points > b.entries[1].points);
  assert.deepEqual(b.entries.map((e) => e.rank), [1, 2]);
  assert.equal(b.board, 'points');
});

test('replaying a level does not add points: only the best per level counts', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  await run(db, ann, NOW);
  const once = (await board(db)).entries[0].points;
  await run(db, ann, new Date(NOW.getTime() + 1000), { good: false }); // a worse replay
  assert.equal((await board(db)).entries[0].points, once);
});

test('this week counts only this Toronto week; all time keeps older runs', async () => {
  const db = await setup();
  const eve = await player(db, 'Eve');
  await run(db, eve, new Date('2026-11-20T17:00:00Z')); // week 47
  const ann = await player(db, 'Ann');
  await run(db, ann, NOW); // week 49
  assert.deepEqual(names(await board(db)), ['Eve', 'Ann'], 'all time: Eve has the same points, earlier');
  assert.deepEqual(names(await board(db, { period: 'week' })), ['Ann'], 'this week: only Ann');
});

test('a player without a nickname is never listed, but gets a rank when they send their token', async () => {
  const db = await setup();
  await run(db, await player(db, 'Ann'), NOW);
  const anon = await player(db, null);
  await run(db, anon, new Date(NOW.getTime() + 500));
  const named = await player(db, 'Ben');
  await run(db, named, new Date(NOW.getTime() + 900));
  const b = await board(db, {}, NOW, anon.playerId);
  assert.deepEqual(names(b), ['Ann', 'Ben']);
  // Same points as Ann, but got there before Ben: 2nd among the named players.
  assert.deepEqual(b.me, { rank: 2, points: b.entries[0].points });
  assert.equal((await board(db)).me, null, 'no token, no "me"');
});

test('only the current data layout counts (SPEC 14.7): an older best is not listed', async () => {
  const db = await setup();
  await db.collection('bests').updateOne({ _id: 'old-1:quick-sort:1' }, {
    $set: { playerId: 'old-1', nickname: 'Old', mode: 'quick-sort', level: 1, dataVersion: '0.2.0', score: 99999, accuracy: 1, achievedAt: NOW },
  }, { upsert: true });
  await run(db, await player(db, 'Ann'), NOW);
  assert.deepEqual(names(await board(db)), ['Ann']);
});

test('streaks: the current streak as it shows today; a lapsed streak shows 0 and is not listed', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  await run(db, ann, new Date(NOW.getTime() - DAY)); // yesterday first, then today: Ann's streak is 2
  await run(db, ann, NOW);
  await run(db, await player(db, 'Ben'), NOW); // Ben: 1 day
  await run(db, await player(db, 'Cat'), new Date(NOW.getTime() - 10 * DAY)); // lapsed
  await player(db, 'Dan'); // never played
  const b = await board(db, { board: 'streaks' });
  assert.deepEqual(names(b), ['Ann', 'Ben']);
  assert.deepEqual(b.entries.map((e) => [e.current, e.best]), [[2, 2], [1, 1]]);
});

test('streaks: an unnamed player sees their place; a streak of 0 has no place', async () => {
  const db = await setup();
  await run(db, await player(db, 'Ann'), NOW);
  const anon = await player(db, null);
  await run(db, anon, NOW);
  const b = await board(db, { board: 'streaks' }, NOW, anon.playerId);
  assert.deepEqual(b.me, { rank: 2, current: 1, best: 1 }, 'same streak as Ann, but no name: Ann is first');
});

test('limit caps the list; "me" is still ranked beyond it', async () => {
  const db = await setup();
  for (const [i, n] of ['Ann', 'Ben', 'Cat'].entries()) await run(db, await player(db, n), new Date(NOW.getTime() + i * 1000));
  const cat = (await db.collection('players').findOne({ nickname: 'Cat' }))._id;
  const b = await board(db, { limit: 2 }, NOW, cat);
  assert.equal(b.entries.length, 2);
  assert.equal(b.me.rank, 3);
});

test('query checks: board, period and limit', () => {
  assert.throws(() => parseQuery({ board: 'juggle' }), (e) => e.status === 400 && e.code === 'invalid_query');
  assert.throws(() => parseQuery({ board: 'points', period: 'year' }), (e) => e.code === 'invalid_query');
  for (const limit of ['0', `${MAX_LIMIT + 1}`, '1.5', 'many']) {
    assert.throws(() => parseQuery({ limit }), (e) => e.code === 'invalid_query', limit);
  }
  assert.deepEqual(parseQuery({}), { board: 'points', period: 'week', limit: 20 });
  assert.deepEqual(parseQuery({ board: 'streaks' }), { board: 'streaks', period: 'now', limit: 20 });
  assert.equal(parseQuery({ limit: '7', period: 'all' }).limit, 7);
});

test('GET /api/leaderboard: a bad query is 400; a missing or unknown token is ignored, not 401', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  await run(db, ann, NOW);
  const get = (query, headers = {}) => handle(leaderboardRoute, { method: 'GET', headers, query }, deps(db, NOW), { methods: ['GET'] });
  assert.equal((await get({ board: 'nope' })).status, 400);
  const ok = await get({ board: 'points', period: 'all' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.entries[0].nickname, 'Ann');
  assert.equal(ok.body.me, null);
  const unknown = await get({ board: 'points' }, { authorization: 'Bearer nope-nope-nope-nope-nope-nope' });
  assert.deepEqual([unknown.status, unknown.body.me], [200, null]);
  const mine = await get({ board: 'points' }, { authorization: `Bearer ${ann.token}` });
  assert.deepEqual(mine.body.me, { rank: 1, points: ok.body.entries[0].points });
  assert.equal((await handle(leaderboardRoute, { method: 'POST', headers: {}, body: {} }, deps(db, NOW), { methods: ['GET'] })).status, 405);
});

test('boards are cached for 30 seconds (SPEC 14.7)', async () => {
  const db = await setup();
  await run(db, await player(db, 'Ann'), NOW);
  const first = await board(db, {}, NOW);
  await run(db, await player(db, 'Ben'), new Date(NOW.getTime() + 5000));
  const soon = await board(db, {}, new Date(NOW.getTime() + 5000));
  assert.equal(soon.entries.length, first.entries.length, 'still the cached board');
  const later = await board(db, {}, new Date(NOW.getTime() + CACHE_MS + 1000));
  assert.equal(later.entries.length, first.entries.length + 1);
});

test('the summary gets this player\'s places: points this week and all time, and the streak board', async () => {
  const db = await setup();
  await run(db, await player(db, 'Ann'), NOW);
  const ben = await player(db, 'Ben');
  const res = await run(db, ben, new Date(NOW.getTime() + 1000), { good: false });
  assert.deepEqual(res.rank.points.week, { rank: 2, points: 0 });
  assert.deepEqual(res.rank.points.all, { rank: 2, points: 0 });
  assert.deepEqual(res.rank.streak, { rank: 2, current: 1, best: 1 });
});

test('a best saved in this layout counts even without newer fields (records from before a deploy)', async () => {
  const db = await setup();
  await db.collection('bests').updateOne({ _id: 'old-2:quick-sort:1' }, {
    $set: { playerId: 'old-2', nickname: 'Earlier', mode: 'quick-sort', level: 1, dataVersion: data.version, score: 120, accuracy: 1, achievedAt: NOW },
  }, { upsert: true });
  assert.deepEqual(names(await board(db)), ['Earlier']);
});
