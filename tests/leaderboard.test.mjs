// GET /api/leaderboard (SPEC.md 14.7, 17.3): points are the sum of Today's sort
// scores (this week or all time), streaks are the current daily streak. Only
// named players are listed. In-memory db; no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer } from '../api/_lib/players.js';
import { submitRun } from '../api/_lib/results.js';
import { leaderboardBody, parseQuery, MAX_LIMIT } from '../api/_lib/leaderboard.js';
import { handle } from '../api/_lib/http.js';
import { readConfig } from '../api/_lib/config.js';
import { leaderboardRoute, meRoute } from '../api/_lib/routes.js';
import { dailyItems } from '../js/daily.js';
import { torontoDay } from '../js/streak.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-09T17:00:00Z'); // Wednesday of 2026-W50 in Toronto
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

// Today's sort for the Toronto day of `when`: every item right, or every item in the wrong bin (score 0).
async function run(db, p, when, { good = true } = {}) {
  const day = torontoDay(when);
  const doc = await db.collection('players').findOne({ _id: p.playerId });
  const answers = dailyItems(data.items, day).map((it) => ({
    itemId: it.id, ms: 1500, bin: good ? it.bin : (it.bin === 'special' ? 'garbage' : 'special'),
  }));
  const body = { runId: randomUUID(), mode: 'daily', day, dataVersion: data.version, answers };
  return submitRun(db, doc, body, when);
}

const board = (db, over = {}, now = NOW, playerId = null) => leaderboardBody(db, { board: 'score', period: 'all', limit: 20, ...over }, { playerId, now });
const names = (b) => b.entries.map((e) => e.nickname);
const daysAgo = (n) => new Date(NOW.getTime() - n * DAY);

test('points, all time: the sum of Today\'s sort scores; ties go to whoever got there first', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  const ben = await player(db, 'Ben');
  const cat = await player(db, 'Cat');
  await run(db, ann, daysAgo(1));
  await run(db, ann, NOW); // Ann: two days
  await run(db, ben, new Date(NOW.getTime() + 1000));
  await run(db, cat, new Date(NOW.getTime() + 2000), { good: false });
  const b = await board(db);
  assert.deepEqual(names(b), ['Ann', 'Ben'], 'Cat scored 0 and is not listed');
  assert.equal(b.entries[0].score, 2 * b.entries[1].score);
  assert.deepEqual(b.entries.map((e) => e.rank), [1, 2]);
  assert.equal(b.board, 'score');
});

test('one Today\'s sort a day: a second run on the same day is refused, so points can\'t be farmed', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  await run(db, ann, NOW);
  const once = (await board(db)).entries[0].score;
  await assert.rejects(run(db, ann, new Date(NOW.getTime() + 1000)), (e) => e.code === 'already_played');
  assert.equal((await board(db)).entries[0].score, once);
});

test('this week counts only this Toronto week; all time keeps older days', async () => {
  const db = await setup();
  const eve = await player(db, 'Eve');
  await run(db, eve, new Date('2026-11-20T17:00:00Z')); // week 47
  const ann = await player(db, 'Ann');
  await run(db, ann, NOW); // week 50
  assert.deepEqual(names(await board(db)), ['Eve', 'Ann'], 'all time: the same score, Eve got there first');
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
  assert.deepEqual(b.me, { rank: 2, score: b.entries[0].score });
  assert.equal((await board(db)).me, null, 'no token, no "me"');
});

test('only the current data layout counts (SPEC 14.7): a run from an older layout is not listed', async () => {
  const db = await setup();
  await db.collection('results').insertOne({
    _id: 'old-1', playerId: 'old-1', runId: randomUUID(), mode: 'daily', day: '2026-12-09', level: null,
    dataVersion: '0.2.0', score: 99999, accuracy: 1, correct: 5, total: 5, items: [], group: null,
    week: '2026-W50', createdAt: NOW, response: {},
  });
  await db.collection('players').insertOne({ _id: 'old-1', tokenHash: 'x', nickname: 'Old', streak: { current: 0, best: 0, lastDay: null } });
  await run(db, await player(db, 'Ann'), NOW);
  assert.deepEqual(names(await board(db)), ['Ann']);
});

test('after a data version change the streak and the score boards count the same days (SPEC 14.3, 14.7)', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  // Two days of Today's sort on an older data version: a 2-day streak kept on that version.
  await run(db, ann, daysAgo(2));
  await run(db, ann, daysAgo(1));
  await db.collection('results').updateMany({ playerId: ann.playerId }, { $set: { dataVersion: '0.2.0' } });
  await db.collection('players').updateOne({ _id: ann.playerId }, { $set: { streakLayout: '0.2' } });
  // Today, on this version: the old days are gone from every board, so the streak starts over.
  const today = await run(db, ann, NOW);
  assert.equal(today.streak.current, 1, 'the summary says day 1');
  const streak = await board(db, { board: 'streaks' }, NOW, ann.playerId);
  const all = await board(db, { period: 'all' }, NOW, ann.playerId);
  assert.deepEqual([streak.me.current, streak.me.best], [1, 1], 'streak board: today only');
  assert.equal(all.me.score, today.score, 'all-time score: today only');
  const me = await handle(meRoute, { method: 'GET', headers: { authorization: `Bearer ${ann.token}` } }, deps(db, NOW), METHODS);
  assert.equal(me.body.streak.current, 1, 'Home shows the same streak');
});

test('streaks: the current streak as it shows today; a lapsed streak shows 0 and is not listed', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  await run(db, ann, daysAgo(1)); // yesterday first, then today: Ann's streak is 2
  await run(db, ann, NOW);
  await run(db, await player(db, 'Ben'), NOW); // Ben: 1 day
  await run(db, await player(db, 'Cat'), daysAgo(10)); // lapsed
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
  assert.throws(() => parseQuery({ board: 'score', period: 'year' }), (e) => e.code === 'invalid_query');
  for (const limit of ['0', `${MAX_LIMIT + 1}`, '1.5', 'many']) {
    assert.throws(() => parseQuery({ limit }), (e) => e.code === 'invalid_query', limit);
  }
  assert.deepEqual(parseQuery({}), { board: 'score', period: 'week', limit: 20 });
  assert.deepEqual(parseQuery({ board: 'streaks' }), { board: 'streaks', period: 'now', limit: 20 });
  assert.equal(parseQuery({ limit: '7', period: 'all' }).limit, 7);
});

test('GET /api/leaderboard: a bad query is 400; a missing or unknown token is ignored, not 401', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  await run(db, ann, NOW);
  const get = (query, headers = {}) => handle(leaderboardRoute, { method: 'GET', headers, query }, deps(db, NOW), { methods: ['GET'] });
  assert.equal((await get({ board: 'nope' })).status, 400);
  const ok = await get({ board: 'score', period: 'all' });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.entries[0].nickname, 'Ann');
  assert.equal(ok.body.me, null);
  const unknown = await get({ board: 'score' }, { authorization: 'Bearer nope-nope-nope-nope-nope-nope' });
  assert.deepEqual([unknown.status, unknown.body.me], [200, null]);
  const mine = await get({ board: 'score' }, { authorization: `Bearer ${ann.token}` });
  assert.deepEqual(mine.body.me, { rank: 1, score: ok.body.entries[0].score });
  assert.equal((await handle(leaderboardRoute, { method: 'POST', headers: {}, body: {} }, deps(db, NOW), { methods: ['GET'] })).status, 405);
});

test('a run that was just saved, and a nickname that was just added, show on the board straight away (SPEC 14.7)', async () => {
  const db = await setup();
  const ann = await player(db, 'Ann');
  const before = await board(db, { period: 'week' }, NOW, ann.playerId);
  assert.deepEqual([before.entries.length, before.me], [0, null]);
  const saved = await run(db, ann, new Date(NOW.getTime() + 5000));
  const after = await board(db, { period: 'week' }, new Date(NOW.getTime() + 10000), ann.playerId);
  assert.deepEqual(names(after), ['Ann'], 'the run shows at once, not 30 s later');
  assert.deepEqual(after.me, saved.rank.score.week, 'the board agrees with the summary\'s rank');
  // A player who plays first and adds a nickname after.
  const ben = await player(db);
  await run(db, ben, new Date(NOW.getTime() + 15000));
  await board(db, { period: 'week' }, new Date(NOW.getTime() + 16000), ben.playerId);
  const res = await handle(meRoute, { method: 'PATCH', headers: { authorization: `Bearer ${ben.token}` }, body: { nickname: 'Ben' } }, deps(db, NOW), METHODS);
  assert.equal(res.status, 200);
  const named = await board(db, { period: 'week' }, new Date(NOW.getTime() + 18000), ben.playerId);
  assert.deepEqual(names(named), ['Ann', 'Ben']);
});

test('the summary gets this player\'s places: points this week and all time, and the streak board', async () => {
  const db = await setup();
  await run(db, await player(db, 'Ann'), NOW);
  const ben = await player(db, 'Ben');
  const res = await run(db, ben, new Date(NOW.getTime() + 1000), { good: false });
  // A zero score has no place on the score boards (SPEC 14.7): no rank for Ben there.
  assert.equal(res.rank.score.week, null);
  assert.equal(res.rank.score.all, null);
  assert.deepEqual(res.rank.streak, { rank: 2, current: 1, best: 1 });
});

test('no streak-board rank for a streak of 0 (a lapsed streak has no place)', async () => {
  const { rankFor } = await import('../api/_lib/leaderboard.js');
  const db = await setup();
  const cat = await player(db, 'Cat');
  await run(db, cat, daysAgo(10)); // lapsed: shows 0
  assert.equal(await rankFor(db, { board: 'streaks', period: 'now' }, cat.playerId, NOW), null);
  await run(db, cat, NOW); // back: 1 day
  assert.deepEqual(await rankFor(db, { board: 'streaks', period: 'now' }, cat.playerId, NOW), { rank: 1, current: 1, best: 1 });
});

// ---- Speed: the nicknames come in one query, however many players there are ----

test('a board looks up every nickname in one database query, not one per player', async () => {
  const db = await setup();
  for (let i = 0; i < 12; i++) await run(db, await player(db, `Player${i}`), NOW);
  await run(db, await player(db), NOW); // one without a nickname still gets a place, with no name
  const calls = { findOne: 0, find: 0 };
  const counted = { collection: (n) => {
    const col = db.collection(n);
    if (n !== 'players') return col;
    return { ...col, findOne: (...a) => { calls.findOne++; return col.findOne(...a); }, find: (...a) => { calls.find++; return col.find(...a); } };
  } };
  const b = await board(counted, { limit: 50 });
  assert.equal(calls.findOne, 0, 'no lookup per player');
  assert.equal(calls.find, 1, 'one query for all the nicknames');
  assert.equal(b.entries.length, 12, 'named players are listed');
  assert.ok(names(b).every((n) => /^Player\d+$/.test(n)));
});
