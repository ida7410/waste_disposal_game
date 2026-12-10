// Sortify points (SPEC.md 17.2): each award paid once, the day cap, replays,
// streak bonuses by day, one-time bonuses, and the response and deletion. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer, deletePlayer } from '../api/_lib/players.js';
import { submitRun } from '../api/_lib/results.js';
import { awardRun, pointsSummary } from '../api/_lib/points.js';
import { REWARDS } from '../api/_lib/game-data.js';
import { dailyItems } from '../js/daily.js';
import { torontoDay } from '../js/streak.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const NOW = new Date('2026-12-09T17:00:00Z');
const DAY = 24 * 3600 * 1000;

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const { playerId } = await createAnonymousPlayer(db, { now: NOW, ipHash: randomUUID() });
  return { db, playerId };
}

const daily = (playerId, day, streakCurrent, perfect = false) => ({
  playerId, isDaily: true, day, mode: 'daily', level: null, accuracy: perfect ? 1 : 0.6, perfect, streakCurrent,
});
const level = (playerId, day, mode, lvl, accuracy) => ({
  playerId, isDaily: false, day, mode, level: lvl, accuracy, perfect: accuracy === 1, streakCurrent: 0,
});
const kinds = (awarded) => awarded.map((a) => `${a.kind}:${a.amount}`);

test('Today\'s sort pays daily once; a retry of the same award pays nothing', async () => {
  const { db, playerId } = await setup();
  const run = daily(playerId, '2026-12-09', 1);
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run })), ['daily:10']);
  assert.deepEqual(await awardRun(db, { playerId, now: NOW, run }), [], 'retry: already paid');
  assert.equal((await pointsSummary(db, playerId, '2026-12-09')).balance, 10);
});

test('a perfect Today\'s sort also pays dailyPerfect; a 4 of 5 does not', async () => {
  const { db, playerId } = await setup();
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: daily(playerId, '2026-12-09', 1, true) })), ['daily:10', 'dailyPerfect:5']);
  const other = await setup();
  assert.deepEqual(kinds(await awardRun(db, { playerId: other.playerId, now: NOW, run: daily(other.playerId, '2026-12-09', 1, false) })), ['daily:10']);
});

test('the day cap holds: daily, dailyPerfect and replays together never pass dailyCap', async () => {
  const { db, playerId } = await setup();
  const rewards = { ...REWARDS, dailyCap: 12 }; // a lower cap, so the cap is reached in a test
  // Level 2 is cleared the day before, so a repeat on 12-09 is a replay (not a first clear).
  await awardRun(db, { playerId, now: NOW, rewards, run: level(playerId, '2026-12-08', 'quick-sort', 2, 0.9) });
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, rewards, run: daily(playerId, '2026-12-09', 1, true) })), ['daily:10', 'dailyPerfect:2']);
  assert.deepEqual(await awardRun(db, { playerId, now: NOW, rewards, run: level(playerId, '2026-12-09', 'quick-sort', 2, 0.9) }), [], 'the cap is used up');
  assert.equal((await pointsSummary(db, playerId, '2026-12-09')).today, 12, 'today: the cap');
  // Next day the cap starts again.
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, rewards, run: level(playerId, '2026-12-10', 'quick-sort', 2, 0.9) })), ['replay:1']);
});

test('replays stop at 3 a day', async () => {
  const { db, playerId } = await setup();
  await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-08', 'quick-sort', 1, 0.9) }); // cleared the day before
  const got = [];
  for (let i = 0; i < 5; i++) {
    got.push(...kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', 'quick-sort', 1, 0.9) })));
  }
  assert.deepEqual(got, ['replay:1', 'replay:1', 'replay:1'], 'three replays, then none');
});

test('a level run that earns levelFirst is not a replay', async () => {
  const { db, playerId } = await setup();
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', 'quick-sort', 1, 0.9) })), ['levelFirst:5']);
});

test('a replay pays only at 70% or more: a 60% repeat pays nothing', async () => {
  const { db, playerId } = await setup();
  await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-08', 'quick-sort', 1, 0.9) });
  assert.deepEqual(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', 'quick-sort', 1, 0.6) }), []);
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', 'quick-sort', 1, 0.7) })), ['replay:1']);
});

test('levelFirst needs 70%: 69% pays nothing, 70% pays once ever', async () => {
  const { db, playerId } = await setup();
  assert.deepEqual(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', 'quick-sort', 1, 0.69) }), [], '69%: no levelFirst, and no replay below 70%');
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', 'quick-sort', 1, 0.7) })), ['levelFirst:5']);
  // A repeat that earns none of the one-time bonuses is a replay (1 point, 3 a day).
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-10', 'quick-sort', 1, 0.95) })), ['replay:1'], 'the same level again: a replay, not levelFirst');
});

test('stepFirst once a step is cleared, course once all three steps are; course is paid once ever', async () => {
  const { db, playerId } = await setup();
  const steps = { 'quick-sort': [1, 2, 3, 4], 'prep-sort': [1, 2, 3, 4], 'ask-questions': [1, 2, 3, 4] };
  const paid = [];
  for (const [mode, levels] of Object.entries(steps)) {
    for (const lvl of levels) {
      paid.push(...kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-09', mode, lvl, 0.8) })));
    }
  }
  assert.equal(paid.filter((k) => k.startsWith('levelFirst')).length, 12);
  assert.equal(paid.filter((k) => k === 'stepFirst:15').length, 3);
  assert.equal(paid.filter((k) => k === 'course:50').length, 1);
  // Replaying the course later pays nothing more: only the replay point.
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: level(playerId, '2026-12-11', 'quick-sort', 2, 0.95) })), ['replay:1']);
  assert.equal((await pointsSummary(db, playerId, '2026-12-11')).balance, 12 * 5 + 3 * 15 + 50 + 1);
});

test('a streak bonus pays each time the streak reaches a multiple, by day (a rebuilt streak pays again)', async () => {
  const { db, playerId } = await setup();
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: daily(playerId, '2026-12-09', 7) })), ['daily:10', 'streak7:20']);
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: daily(playerId, '2026-12-10', 8) })), ['daily:10']);
  // The streak breaks and is rebuilt to 7 later: it pays again.
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: daily(playerId, '2026-12-30', 7) })), ['daily:10', 'streak7:20']);
  assert.deepEqual(kinds(await awardRun(db, { playerId, now: NOW, run: daily(playerId, '2027-01-29', 30) })), ['daily:10', 'streak30:50']);
});

test('the ledger keeps the newest 10 entries, and today\'s total', async () => {
  const { db, playerId } = await setup();
  for (let i = 0; i < 12; i++) {
    const day = torontoDay(new Date(Date.UTC(2026, 0, 1) + i * DAY));
    await awardRun(db, { playerId, now: new Date(Date.UTC(2026, 0, 1) + i * DAY), run: daily(playerId, day, 1) });
  }
  const s = await pointsSummary(db, playerId, torontoDay(new Date(Date.UTC(2026, 0, 12))));
  assert.equal(s.history.length, 10);
  assert.equal(s.balance, 120);
  assert.equal(s.today, 10);
  assert.equal(s.history[0].day, torontoDay(new Date(Date.UTC(2026, 0, 12))), 'newest first');
});

test('two awards for the same key racing: paid once', async () => {
  const { db, playerId } = await setup();
  const run = daily(playerId, '2026-12-09', 1, true);
  await Promise.all([awardRun(db, { playerId, now: NOW, run }), awardRun(db, { playerId, now: NOW, run })]);
  assert.equal((await pointsSummary(db, playerId, '2026-12-09')).balance, 15);
});

// ---- Through the results route ----

const dayAnswers = (day) => dailyItems(data.items, day).map((it) => ({ itemId: it.id, ms: 1500, bin: it.bin }));

test('a Today\'s sort response carries the points paid; a retry pays nothing more; a second run is refused', async () => {
  const { db, playerId } = await setup();
  const player = await db.collection('players').findOne({ _id: playerId });
  const day = torontoDay(NOW);
  const body = { runId: randomUUID(), mode: 'daily', day, dataVersion: data.version, answers: dayAnswers(day) };
  const first = await submitRun(db, player, body, NOW);
  assert.deepEqual(first.points.awarded.map((a) => a.kind), ['daily', 'dailyPerfect']);
  assert.equal(first.points.balance, 15);
  const again = await submitRun(db, player, body, NOW);
  assert.deepEqual(again.points, first.points, 'the same run, the same result');
  await assert.rejects(submitRun(db, player, { ...body, runId: randomUUID() }, NOW), (e) => e.code === 'already_played');
  assert.equal((await pointsSummary(db, playerId, day)).balance, 15, 'nothing more paid');
});

test('deleting the player deletes the ledger', async () => {
  const { db, playerId } = await setup();
  await awardRun(db, { playerId, now: NOW, run: daily(playerId, '2026-12-09', 1) });
  await deletePlayer(db, playerId);
  assert.equal(db.collection('points')._all().length, 0);
});

test('a player who has never sent a run has no points', async () => {
  const { db, playerId } = await setup();
  assert.deepEqual(await pointsSummary(db, playerId, '2026-12-09'), { balance: 0, today: 0, history: [] });
});
