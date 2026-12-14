// Today's sort (SPEC.md 17.1, 16.6): the same five for everyone on a Toronto date,
// the done-today marker, the embed hook, the Toronto countdown (clock-change days),
// and the server's rules for daily runs. No network.
import { layoutOf } from '../js/levels.js';
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { dailyItems, markDailyDone, isDailyDone, seedDailyRun, DAILY_KEY, DAILY_SIZE } from '../js/daily.js';
import { msUntilTorontoMidnight, torontoDay, addDays } from '../js/streak.js';
import { loadRun, RUN_KEY } from '../js/run-save.js';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer } from '../api/_lib/players.js';
import { submitRun } from '../api/_lib/results.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const HOUR = 3600 * 1000;

function memoryStore() {
  const map = new Map();
  return { getItem: (k) => map.get(k) ?? null, setItem: (k, v) => map.set(k, String(v)), removeItem: (k) => map.delete(k), map };
}

// ---- The pick ----

const DAYS = Array.from({ length: 730 }, (_, i) => addDays('2026-01-01', i));

test('the same date gives the same five, in the same order', () => {
  for (const day of ['2026-12-09', '2027-03-14']) {
    assert.deepEqual(dailyItems(data.items, day).map((it) => it.id), dailyItems(data.items, day).map((it) => it.id));
  }
  // Independent of the order of the data file.
  const reversed = [...data.items].reverse();
  assert.deepEqual(dailyItems(reversed, '2026-12-09').map((it) => it.id), dailyItems(data.items, '2026-12-09').map((it) => it.id));
});

test('every day has five different items, from verified items with no prep steps', () => {
  for (const day of DAYS) {
    const five = dailyItems(data.items, day);
    assert.equal(five.length, DAILY_SIZE, day);
    assert.equal(new Set(five.map((it) => it.id)).size, DAILY_SIZE, `${day} repeats an item`);
    for (const it of five) {
      assert.equal(it.verified, true, `${day}: ${it.id} is not verified`);
      assert.deepEqual(it.steps, [], `${day}: ${it.id} needs prep`);
    }
  }
});

test('every day has at least three bins and at least one Level 3 or 4 item', () => {
  for (const day of DAYS) {
    const five = dailyItems(data.items, day);
    assert.ok(new Set(five.map((it) => it.bin)).size >= 3, `${day}: fewer than 3 bins`);
    assert.ok(five.some((it) => it.level >= 3), `${day}: no Level 3 or 4 item`);
  }
});

test('different days usually give different sorts', () => {
  const sorts = new Set(DAYS.slice(0, 60).map((day) => dailyItems(data.items, day).map((it) => it.id).join(',')));
  assert.ok(sorts.size > 50, `only ${sorts.size} different sorts in 60 days`);
});

// ---- The done-today marker (keyed to the Toronto date) ----

test('the done marker is for today only: it is ignored from the next Toronto day', () => {
  const store = memoryStore();
  const evening = new Date('2026-12-09T23:30:00Z'); // 6:30 pm Toronto
  assert.equal(isDailyDone(evening, store), false);
  markDailyDone(evening, store);
  assert.equal(isDailyDone(evening, store), true);
  assert.equal(isDailyDone(new Date('2026-12-09T23:59:00Z'), store), true, 'still today in Toronto');
  assert.equal(isDailyDone(new Date('2026-12-10T05:01:00Z'), store), false, 'Dec 10 in Toronto');
});

test('the done marker is safe with blocked or damaged storage', () => {
  const blocked = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('blocked'); } };
  assert.doesNotThrow(() => markDailyDone(new Date(), blocked));
  assert.equal(isDailyDone(new Date(), blocked), false);
  const damaged = memoryStore();
  damaged.setItem(DAILY_KEY, '{nope');
  assert.equal(isDailyDone(new Date(), damaged), false);
});

// ---- The embed card's answer (16.6, hook E1) ----

test('the item-of-the-day answer seeds today\'s run as item 1, so it counts in the full game', () => {
  const store = memoryStore();
  const now = new Date('2026-12-09T17:00:00Z');
  const [first, second] = dailyItems(data.items, torontoDay(now));
  const answer = { itemId: first.id, ms: 4000, bin: first.bin, correct: true };
  assert.equal(seedDailyRun(data.items, { ...answer, itemId: second.id }, { now, dataVersion: data.version, store }), false, 'not item 1');
  assert.equal(seedDailyRun(data.items, answer, { now, dataVersion: data.version, store }), true);
  const saved = loadRun({ now, layout: layoutOf(data.version), store });
  assert.equal(saved.mode, 'daily');
  assert.equal(saved.day, torontoDay(now));
  assert.equal(saved.results.length, 1, 'item 1 is already answered');
  assert.equal(seedDailyRun(data.items, answer, { now, dataVersion: data.version, store }), false, 'a run for today is already saved');
});

// ---- The countdown on the Toronto clock-change days (17.1) ----

test('the countdown to midnight is 12 hours on an ordinary day', () => {
  assert.equal(msUntilTorontoMidnight(new Date('2026-12-09T17:00:00Z')), 12 * HOUR); // 12:00 noon Toronto
});

test('the countdown is right on the 25-hour day (clocks go back, Sunday 1 November 2026)', () => {
  const start = new Date('2026-11-01T04:30:00Z'); // 00:30 EDT on 1 November
  assert.equal(msUntilTorontoMidnight(start), 24.5 * HOUR, 'the day runs to 00:00 EST on 2 November');
  assert.equal(msUntilTorontoMidnight(new Date('2026-11-01T06:00:00Z')), 23 * HOUR, 'and it is counted down properly after the change');
});

test('the countdown is right on the 23-hour day (clocks go forward, Sunday 14 March 2027)', () => {
  const start = new Date('2027-03-14T05:30:00Z'); // 00:30 EST on 14 March
  assert.equal(msUntilTorontoMidnight(start), 22.5 * HOUR, 'the day runs to 00:00 EDT on 15 March');
  assert.equal(msUntilTorontoMidnight(new Date('2027-03-14T05:00:00Z')), 23 * HOUR, '00:00 EST: the whole 23-hour day is ahead');
});

// ---- The server's rules for Today's sort ----

const NOW = new Date('2026-12-09T17:00:00Z');
const dayAnswers = (day, good = true) => dailyItems(data.items, day).map((it) => ({
  itemId: it.id, ms: 1500, bin: good ? it.bin : (it.bin === 'special' ? 'garbage' : 'special'),
}));

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const { playerId } = await createAnonymousPlayer(db, { now: NOW, ipHash: 'x' });
  const player = await db.collection('players').findOne({ _id: playerId });
  return { db, player };
}

const body = (day, answers, over = {}) => ({ runId: randomUUID(), mode: 'daily', day, dataVersion: data.version, answers, ...over });

test('the server accepts today\'s sort and gives its five items\' score', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const res = await submitRun(db, player, body(day, dayAnswers(day)), NOW);
  assert.equal(res.total, DAILY_SIZE);
  assert.equal(res.score, 50, 'five right at 10 each');
  assert.equal(res.best, null, 'no best of its own: the boards sum the days');
});

test('a day other than today gets 409 stale_day, and nothing is stored', async () => {
  const { db, player } = await setup();
  const yesterday = addDays(torontoDay(NOW), -1);
  await assert.rejects(submitRun(db, player, body(yesterday, dayAnswers(yesterday)), NOW), (e) => e.status === 409 && e.code === 'stale_day');
  const tomorrow = addDays(torontoDay(NOW), 1);
  await assert.rejects(submitRun(db, player, body(tomorrow, dayAnswers(tomorrow)), NOW), (e) => e.code === 'stale_day');
  assert.equal(db.collection('results')._all().length, 0);
});

test('a retry with the same runId returns the stored result, even after midnight', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const b = body(day, dayAnswers(day));
  const first = await submitRun(db, player, b, NOW);
  const later = new Date(NOW.getTime() + 8 * HOUR); // 1 am the next day
  const again = await submitRun(db, await db.collection('players').findOne({ _id: player._id }), b, later);
  assert.deepEqual(again, first);
});

test('a second Today\'s sort on the same day is 409 already_played, and changes nothing', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  await submitRun(db, player, body(day, dayAnswers(day)), NOW);
  await assert.rejects(submitRun(db, player, body(day, dayAnswers(day, false)), NOW), (e) => e.status === 409 && e.code === 'already_played');
  assert.equal(db.collection('results')._all().length, 1);
});

test('the run must cover exactly today\'s five items', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const answers = dayAnswers(day);
  await assert.rejects(submitRun(db, player, body(day, answers.slice(1)), NOW), (e) => e.status === 422 && e.code === 'invalid_run');
  const other = data.items.find((it) => !dayAnswers(day).some((a) => a.itemId === it.id));
  await assert.rejects(submitRun(db, player, body(day, [...answers.slice(1), { itemId: other.id, ms: 1, bin: other.bin }]), NOW), (e) => e.code === 'invalid_run');
});

test('a tampered score is ignored: the server re-scores the bins', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const res = await submitRun(db, player, body(day, dayAnswers(day, false), { score: 999 }), NOW);
  assert.equal(res.score, 0);
});

test('a bad day is 400', async () => {
  const { db, player } = await setup();
  await assert.rejects(submitRun(db, player, body('9 Dec', dayAnswers(torontoDay(NOW))), NOW), (e) => e.status === 400);
});

test('Today\'s sort counts the streak; a level run leaves it alone', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const level = { runId: randomUUID(), mode: 'quick-sort', level: 1, dataVersion: data.version,
    answers: data.items.filter((it) => it.level === 1).map((it) => ({ itemId: it.id, ms: 1500, bin: it.bin })) };
  const afterLevel = await submitRun(db, player, level, NOW);
  assert.equal(afterLevel.streak.current, 0, 'practice does not count');
  const afterDaily = await submitRun(db, await db.collection('players').findOne({ _id: player._id }), body(day, dayAnswers(day)), NOW);
  assert.equal(afterDaily.streak.current, 1);
});

test('the countdown reads in hours and minutes, rounded up to the minute', async () => {
  const { countdownText } = await import('../js/text.js');
  assert.equal(countdownText(12 * HOUR), '12 h');
  assert.equal(countdownText(4 * HOUR + 18 * 60000), '4 h 18 min');
  assert.equal(countdownText(45 * 60000), '45 min');
  assert.equal(countdownText(1), '1 min', 'never "0 min"');
});

test('the server\'s answers about Today\'s sort read plainly', async () => {
  const { serverResultText } = await import('../js/text.js');
  assert.equal(serverResultText({ ok: false, code: 'stale_day' }), 'That was yesterday’s sort. Today’s is ready.');
  assert.equal(serverResultText({ ok: false, code: 'already_played' }), 'Today’s sort is already counted, on this device or another.');
  assert.equal(serverResultText({ ok: false, code: 'offline' }), 'Couldn’t save online.');
});

test('two different runs for the same day racing: one counts, the other is already_played', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const outcomes = await Promise.allSettled([
    submitRun(db, player, body(day, dayAnswers(day)), NOW),
    submitRun(db, player, body(day, dayAnswers(day, false)), NOW),
  ]);
  const won = outcomes.filter((o) => o.status === 'fulfilled');
  const lost = outcomes.filter((o) => o.status === 'rejected');
  assert.equal(won.length, 1);
  assert.equal(lost.length, 1);
  assert.equal(lost[0].reason.code, 'already_played');
  assert.equal(db.collection('results')._all().length, 1, 'stored once');
});

test('the same run sent twice at once is counted once; both get its result', async () => {
  const { db, player } = await setup();
  const day = torontoDay(NOW);
  const b = body(day, dayAnswers(day));
  const outcomes = await Promise.allSettled([submitRun(db, player, b, NOW), submitRun(db, player, b, NOW)]);
  assert.ok(outcomes.every((o) => o.status === 'fulfilled'), 'a retry is not an error');
  assert.equal(outcomes[0].value.score, outcomes[1].value.score);
  assert.equal(db.collection('results')._all().length, 1);
});
