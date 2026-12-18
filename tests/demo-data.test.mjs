// scripts/demo-data.mjs: demo players fill every board, the boards agree with each other,
// scores follow the rules, and `remove` takes out only demo documents. In-memory db.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer, streakOf } from '../api/_lib/players.js';
import { leaderboardBody } from '../api/_lib/leaderboard.js';
import { addDemo, removeDemo, buildDemo, DEMO_DAYS } from '../scripts/demo-data.mjs';
import { addDays, torontoDay } from '../js/streak.js';

const NOW = new Date('2026-12-18T15:00:00Z'); // 10 am Friday in Toronto

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  return db;
}
const board = (db, q) => leaderboardBody(db, { limit: 50, period: 'week', ...q }, { now: NOW });

test('demo data fills the score boards (this week, all time) and the streak board', async () => {
  const db = await setup();
  await addDemo(db, NOW);
  assert.ok((await board(db, { board: 'score', period: 'week' })).entries.length >= 10);
  assert.ok((await board(db, { board: 'score', period: 'all' })).entries.length >= 10);
  assert.ok((await board(db, { board: 'streaks' })).entries.length >= 8);
});

test('demo scores follow the rules and every streak matches the days played', async () => {
  const { players, results } = buildDemo(NOW);
  const today = torontoDay(NOW);
  for (const r of results) {
    assert.ok(r.score >= 0 && r.score <= 10 * r.total, `${r._id}: score ${r.score}`);
    assert.equal(r.score, r.items.reduce((n, it) => n + it.points, 0));
    assert.ok(r.day >= addDays(today, -(DEMO_DAYS - 1)) && r.day <= today);
    assert.ok(r.createdAt <= NOW && torontoDay(r.createdAt) === r.day, `${r._id} played on its own day, not later than now`);
  }
  for (const p of players) {
    const days = new Set(results.filter((r) => r.playerId === p._id).map((r) => r.day));
    let current = 0;
    for (let d = p.streak.lastDay; days.has(d); d = addDays(d, -1)) current += 1;
    assert.equal(p.streak.current, current, `${p.nickname}: streak is the run of days up to the last one`);
    assert.deepEqual(streakOf(p), p.streak, `${p.nickname}: kept on this data version`);
  }
});

test('remove takes out only the demo data; add twice does not double it', async () => {
  const db = await setup();
  const real = await createAnonymousPlayer(db, { now: NOW, ipHash: 'x' });
  const first = await addDemo(db, NOW);
  const again = await addDemo(db, NOW);
  assert.deepEqual(again, first);
  assert.equal((await db.collection('players').find({ demo: true }).toArray()).length, first.players);
  assert.deepEqual(await removeDemo(db), first);
  assert.equal((await db.collection('results').find({ demo: true }).toArray()).length, 0);
  assert.ok(await db.collection('players').findOne({ _id: real.playerId }), 'a real player stays');
});
