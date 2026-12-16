// POST /api/results (O3): server re-scoring, plausibility, idempotency, rate
// limits, streak, bests and ranks. In-memory db; no network (SPEC.md 14.11).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer } from '../api/_lib/players.js';
import { submitRun, RUNS_PER_PLAYER_PER_HOUR } from '../api/_lib/results.js';
import { handle } from '../api/_lib/http.js';
import { readConfig } from '../api/_lib/config.js';
import { resultsRoute } from '../api/_lib/routes.js';
import { hashToken } from '../api/_lib/auth.js';
import { createItemState, applyAction } from '../js/state.js';
import { scoreSort, scorePrep, scoreQuestions, totalScore, accuracy } from '../js/scoring.js';
import { createFlow, nodeById, routeTo, startWalk, answerWalk, expectedEmptyAnswer, currentPrompt } from '../js/flow.js';
import { levelsFor, levelItemsFor, learnGroups } from '../js/levels.js';
import { isoWeek, torontoDay } from '../js/streak.js';
import { dailyItems } from '../js/daily.js';

// Today's sort for a Toronto day: every item right.
const dailyAnswers = (day) => dailyItems(data.items, day).map((it) => quickAnswer(it));

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const flow = createFlow(data);
// Each step's level numbers. Learn the Rules uses Which Bin?'s levels; a run is one item per group (SPEC 7.2).
const LEVELS_BY_MODE = Object.fromEntries(['quick-sort', 'prep-sort', 'ask-questions']
  .map((m) => [m, levelsFor(data, m).map((l) => l.level)]));
// A run's items: the whole level, or for Learn the Rules the first item of each group.
const itemsOf = (level, mode = 'quick-sort') => (mode === 'ask-questions'
  ? learnGroups(levelItemsFor(data, mode, level)).map((g) => g[0])
  : levelItemsFor(data, mode, level));
// Every run needed to play each item at least once: Learn the Rules picks the k-th item of each group.
function runsOf(level, mode) {
  if (mode !== 'ask-questions') return [itemsOf(level, mode)];
  const groups = learnGroups(levelItemsFor(data, mode, level));
  const most = Math.max(...groups.map((g) => g.length));
  return Array.from({ length: most }, (_, k) => groups.map((g) => g[k % g.length]));
}
const byId = (id) => data.items.find((it) => it.id === id);
const NOW = new Date('2026-12-03T17:00:00Z'); // noon in Toronto, Thursday of 2026-W49

async function setup() {
  const db = createMemoryDb();
  await ensureIndexes(db);
  return db;
}

async function newPlayer(db, group = null) {
  const { playerId, token } = await createAnonymousPlayer(db, { now: NOW, ipHash: randomUUID(), group });
  return { player: await db.collection('players').findOne({ _id: playerId }), token };
}

// ---- What the client sends, built the way the game plays ----

const quickAnswer = (item, bin = item.bin) => ({ itemId: item.id, ms: 1500, bin });

function prepAnswer(item, { skip = [] } = {}) {
  const actions = item.steps.filter((s) => !skip.includes(s));
  return { itemId: item.id, ms: 3000, bin: item.bin, actions, noops: 0 };
}

function askAnswer(item, leaf = item.exitNode) {
  let w = startWalk(flow, item);
  const walk = [];
  for (const step of routeTo(flow, leaf)) {
    if (w.done) break;
    const node = nodeById(flow, step.node);
    const answers = node.type === 'prep' ? [expectedEmptyAnswer(item), ...(expectedEmptyAnswer(item) === 'no' ? ['yes'] : [])] : [step.answer];
    for (const a of answers) {
      walk.push({ node: node.id, answer: a });
      w = answerWalk(flow, w, a);
    }
  }
  return { itemId: item.id, ms: 4000, walk };
}

// The client's own score for the same answers.
function clientScore(mode, item, a) {
  if (mode === 'quick-sort') return scoreSort(item, a.bin);
  if (mode === 'prep-sort') {
    const state = a.actions.reduce((s, x) => applyAction(s, x).state, createItemState(item));
    return scorePrep(item, state, a.bin, { noops: a.noops ?? 0 });
  }
  let w = startWalk(flow, item);
  for (const s of a.walk) w = answerWalk(flow, w, s.answer);
  return scoreQuestions(w);
}

const ANSWER = {
  'quick-sort': (it) => quickAnswer(it),
  'prep-sort': (it) => prepAnswer(it),
  'ask-questions': (it) => askAnswer(it),
};
const body = (mode, level, answers, over = {}) => ({ runId: randomUUID(), mode, level, dataVersion: data.version, answers, ...over });

// ---- Re-scoring matches the game ----

test('server score matches the game for all three modes on every item', async () => {
  for (const mode of Object.keys(ANSWER)) {
    for (const level of LEVELS_BY_MODE[mode]) {
      for (const run of runsOf(level, mode)) {
        const db = await setup();
        const { player } = await newPlayer(db);
        const answers = run.map((it) => ANSWER[mode](it));
        const res = await submitRun(db, player, body(mode, level, answers), NOW);
        const client = run.map((it, i) => clientScore(mode, it, answers[i]));
        assert.equal(res.score, totalScore(client), `${mode} L${level} score`);
        assert.equal(res.accuracy, accuracy(client), `${mode} L${level} accuracy`);
        assert.equal(res.total, run.length);
        const [stored] = db.collection('results')._all();
        assert.deepEqual(stored.items.map((x) => x.points), client.map((c) => c.points), `${mode} L${level} per item`);
      }
    }
  }
});

test('wrong answers are scored the game\'s way too', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const level1 = itemsOf(1);
  const learn1 = itemsOf(1, 'ask-questions');
  // Quick Sort: everything in the special bin.
  const quick = level1.map((it) => quickAnswer(it, 'special'));
  const r1 = await submitRun(db, player, body('quick-sort', 1, quick), NOW);
  assert.equal(r1.score, totalScore(level1.map((it, i) => clientScore('quick-sort', it, quick[i]))));
  // Prep & Sort: skip every step.
  // Bin Day has its own levels (0.5.0).
  const binDay1 = itemsOf(1, 'prep-sort');
  const prep = binDay1.map((it) => prepAnswer(it, { skip: it.steps }));
  const r2 = await submitRun(db, player, body('prep-sort', 1, prep), NOW);
  assert.equal(r2.score, totalScore(binDay1.map((it, i) => clientScore('prep-sort', it, prep[i]))));
  // Ask: a miss on the first question for every item.
  const ask = learn1.map((it) => {
    const first = currentPrompt(flow, startWalk(flow, it));
    const right = askAnswer(it).walk[0].answer;
    return { itemId: it.id, ms: 900, walk: [{ node: first.node.id, answer: right === 'yes' ? 'no' : 'yes' }] };
  });
  const r3 = await submitRun(db, player, body('ask-questions', 1, ask), NOW);
  assert.equal(r3.correct, 0);
  assert.equal(r3.score, 0, 'all misses: score never goes below 0');
});

test('a score, accuracy or streak sent by the client is ignored', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const answers = itemsOf(1).map((it) => quickAnswer(it, 'special'));
  const res = await submitRun(db, player, body('quick-sort', 1, answers, { score: 9999, accuracy: 1, streak: { current: 99 } }), NOW);
  assert.notEqual(res.score, 9999);
  assert.ok(res.accuracy < 1);
  assert.equal(res.streak.current, 0, 'a level run does not move the streak (SPEC 14.3)');
});

test('the cereal box has one route: its packaging route is a miss (0.4.0)', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  // Level 1: No to "Is it paper or cardboard?" leaves the cereal box's route, so the walk stops there as a miss.
  const run = itemsOf(1, 'ask-questions');
  assert.ok(run.some((it) => it.id === 'cereal-box'));
  const answers = run.map((it) => (it.id === 'cereal-box' ? askAnswer(it, 'leaf-packaging-blue') : askAnswer(it)));
  const res = await submitRun(db, player, body('ask-questions', 1, answers), NOW);
  assert.equal(res.correct, res.total - 1);
});

test('Bin Day has no "Can\'t empty it now" (0.4.0): an answer that gives up is rejected', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const answers = itemsOf(2, 'prep-sort').map((it) => (it.id === 'coffee-cup'
    ? { itemId: it.id, ms: 2000, bin: 'garbage', actions: [], gaveUp: true }
    : prepAnswer(it)));
  await assert.rejects(submitRun(db, player, body('prep-sort', 2, answers), NOW), (e) => e.code === 'invalid_run');
  assert.equal(db.collection('results')._all().length, 0);
});

// ---- Rejections ----

test('missing, duplicate and unknown items are rejected', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const full = itemsOf(1).map((it) => quickAnswer(it));
  for (const answers of [full.slice(1), [...full, full[0]], [...full.slice(1), quickAnswer(byId('wine-bottle'))]]) {
    await assert.rejects(submitRun(db, player, body('quick-sort', 1, answers), NOW), (e) => e.status === 422 && e.code === 'invalid_run');
  }
  assert.equal(db.collection('results')._all().length, 0);
});

test('no time limit: a very fast run is accepted, and each item time is stored', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const answers = itemsOf(1).map((it, i) => ({ ...quickAnswer(it), ms: i === 3 ? 0 : 120 }));
  const res = await submitRun(db, player, body('quick-sort', 1, answers), NOW);
  assert.equal(res.correct, answers.length);
  const [stored] = db.collection('results')._all();
  assert.deepEqual(stored.items.map((x) => x.ms), answers.map((a) => a.ms));
});

test('a rejected run does not count for the streak, and nothing is stored', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const answers = itemsOf(1).map((it) => quickAnswer(it)).slice(1); // one item missing
  await assert.rejects(submitRun(db, player, body('quick-sort', 1, answers), NOW), (e) => e.code === 'invalid_run');
  assert.equal(db.collection('results')._all().length, 0);
  const p = await db.collection('players').findOne({ _id: player._id });
  assert.equal(p.streak.current, 0);
});

test('bad bodies are 400; another data version is 409', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const answers = itemsOf(1).map((it) => quickAnswer(it));
  const bad = [
    null, [], body('quick-sort', 1, answers, { runId: 'nope' }), body('juggling', 1, answers),
    body('quick-sort', 9, answers), body('quick-sort', 1, 'x'), body('quick-sort', 1, [{ itemId: 'pop-can' }]),
  ];
  for (const b of bad) await assert.rejects(submitRun(db, player, b, NOW), (e) => e.status === 400, JSON.stringify(b)?.slice(0, 60));
  await assert.rejects(submitRun(db, player, body('quick-sort', 1, answers, { dataVersion: '0.1.0' }), NOW), (e) => e.status === 409 && e.code === 'stale_data');
});

test('prep actions that can\'t happen in that order make the run invalid', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const jar = byId('sauce-jar'); // level 2
  const make = (jarActions) => itemsOf(2, 'prep-sort').map((it) => (it.id === 'sauce-jar' ? { ...prepAnswer(it), actions: jarActions } : prepAnswer(it)));
  const reversed = [...jar.steps].reverse();
  await assert.rejects(submitRun(db, player, body('prep-sort', 2, make(reversed)), NOW), (e) => e.code === 'invalid_run');
  await assert.rejects(submitRun(db, player, body('prep-sort', 2, make([...jar.steps, 'pour'])), NOW), (e) => e.code === 'invalid_run');
  await assert.rejects(submitRun(db, player, body('prep-sort', 2, make(['juggle'])), NOW), (e) => e.code === 'invalid_run');
});

test('an Ask walk must follow the questions and reach the end', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const make = (fn) => itemsOf(1, 'ask-questions').map((it, i) => (i === 0 ? fn(askAnswer(it)) : askAnswer(it)));
  const wrongNode = make((a) => ({ ...a, walk: [{ node: 'q-food', answer: 'yes' }, ...a.walk.slice(1)] }));
  // Dropping the last answer leaves a walk that stops early.
  const cutShort = make((a) => ({ ...a, walk: a.walk.slice(0, -1) }));
  const badAnswer = make((a) => ({ ...a, walk: [{ node: a.walk[0].node, answer: 'maybe' }] }));
  for (const answers of [wrongNode, cutShort, badAnswer]) {
    await assert.rejects(submitRun(db, player, body('ask-questions', 1, answers), NOW), (e) => e.code === 'invalid_run');
  }
});

test('a Learn the Rules run is one item from each group (SPEC 7.2)', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const groups = learnGroups(levelItemsFor(data, 'ask-questions', 1));
  const big = groups.find((g) => g.length > 1);
  const run = groups.map((g) => g[0]);
  // The whole level, two items from one group, or a group left out: all rejected.
  const whole = levelItemsFor(data, 'ask-questions', 1).map((it) => askAnswer(it));
  const twoOfOne = [...run, big[1]].map((it) => askAnswer(it));
  const missing = run.slice(1).map((it) => askAnswer(it));
  const outside = [...run.slice(1), byId('greasy-pizza-box')].map((it) => askAnswer(it));
  for (const answers of [whole, twoOfOne, missing, outside]) {
    await assert.rejects(submitRun(db, player, body('ask-questions', 1, answers), NOW), (e) => e.code === 'invalid_run');
  }
  // Any pick from each group counts.
  const other = groups.map((g) => g[g.length - 1]).map((it) => askAnswer(it));
  const res = await submitRun(db, player, body('ask-questions', 1, other), NOW);
  assert.equal(res.total, groups.length);
});

// ---- Idempotency and rate limit ----

test('the same runId is counted once and gets the same answer', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const day = torontoDay(NOW);
  const b = body('daily', null, dailyAnswers(day), { day });
  const first = await submitRun(db, player, b, NOW);
  const fresh = await db.collection('players').findOne({ _id: player._id });
  // A retry after midnight, with the same runId, still gets the stored result (SPEC 14.5).
  const again = await submitRun(db, fresh, b, new Date(NOW.getTime() + 86400000));
  assert.deepEqual(again, first);
  assert.equal(db.collection('results')._all().length, 1);
  const p = await db.collection('players').findOne({ _id: player._id });
  assert.equal(p.streak.current, 1);
});

test(`at most ${RUNS_PER_PLAYER_PER_HOUR} accepted runs per player per hour`, async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const answers = itemsOf(1).map((it) => quickAnswer(it));
  for (let i = 0; i < RUNS_PER_PLAYER_PER_HOUR; i++) await submitRun(db, player, body('quick-sort', 1, answers), NOW);
  await assert.rejects(submitRun(db, player, body('quick-sort', 1, answers), NOW), (e) => e.status === 429);
  await submitRun(db, player, body('quick-sort', 1, answers), new Date(NOW.getTime() + 3600000)); // next hour
});

// ---- Streak (server clock, Toronto days) ----

test("server streak: Today's sort on consecutive days +1, a gap resets, Toronto midnight is the boundary", async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const run = async (iso) => {
    const p = await db.collection('players').findOne({ _id: player._id });
    const day = torontoDay(new Date(iso));
    return submitRun(db, p, body('daily', null, dailyAnswers(day), { day }), new Date(iso));
  };
  assert.equal((await run('2026-12-03T04:58:00Z')).streak.current, 1); // 11:58 pm Dec 2, Toronto
  assert.equal((await run('2026-12-03T05:02:00Z')).streak.current, 2); // 12:02 am Dec 3
  await assert.rejects(run('2026-12-03T20:00:00Z'), (e) => e.code === 'already_played'); // one a day
  const gap = await run('2026-12-06T17:00:00Z');
  assert.deepEqual(gap.streak, { current: 1, best: 2, lastDay: '2026-12-06' });
});

// ---- Bests, groups, weeks ----

test("best score is kept; a worse run later doesn't replace it; only a run that beats an earlier best is 'new'", async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  const perfect = itemsOf(1).map((it) => quickAnswer(it));
  const worse = itemsOf(1).map((it) => quickAnswer(it, 'special'));
  const first = await submitRun(db, player, body('quick-sort', 1, worse), NOW);
  assert.deepEqual(first.best, { score: first.score, isNew: false }, 'a first play is not a new best');
  const better = await submitRun(db, player, body('quick-sort', 1, perfect), new Date(NOW.getTime() + 1000));
  assert.deepEqual(better.best, { score: better.score, isNew: true }, 'beats the earlier best');
  const r3 = await submitRun(db, player, body('quick-sort', 1, worse), new Date(NOW.getTime() + 2000));
  assert.deepEqual(r3.best, { score: better.score, isNew: false });
});

test('results carry the player\'s group and the Toronto week (for later stats and leaderboards)', async () => {
  assert.equal(isoWeek('2026-12-03'), '2026-W49');
  assert.equal(isoWeek('2026-11-30'), '2026-W49'); // Monday
  assert.equal(isoWeek('2026-11-29'), '2026-W48'); // Sunday before
  assert.equal(isoWeek('2027-01-01'), '2026-W53');
  const db = await setup();
  const { player } = await newPlayer(db, 'venue-a');
  await submitRun(db, player, body('quick-sort', 1, itemsOf(1).map((it) => quickAnswer(it))), NOW);
  const [stored] = db.collection('results')._all();
  assert.deepEqual([stored.group, stored.week, stored.day], ['venue-a', '2026-W49', '2026-12-03']);
});

test('POST /api/results needs a valid token', async () => {
  const db = await setup();
  const { player, token } = await newPlayer(db);
  const deps = { config: readConfig({}), getDb: async () => db, now: () => NOW, log: () => {} };
  const b = body('quick-sort', 1, itemsOf(1).map((it) => quickAnswer(it)));
  const noAuth = await handle(resultsRoute, { method: 'POST', headers: {}, body: b }, deps, { methods: ['POST'] });
  assert.equal(noAuth.status, 401);
  const ok = await handle(resultsRoute, { method: 'POST', headers: { authorization: `Bearer ${token}` }, body: b }, deps, { methods: ['POST'] });
  assert.equal(ok.status, 200);
  assert.equal(ok.body.total, itemsOf(1).length);
  assert.equal(player.tokenHash, hashToken(token));
});

test('a best saved on another data layout is replaced, even by a lower score (SPEC 14.8)', async () => {
  const db = await setup();
  const { player } = await newPlayer(db);
  await db.collection('bests').updateOne({ _id: `${player._id}:quick-sort:1` }, {
    $set: { playerId: player._id, mode: 'quick-sort', level: 1, dataVersion: '0.2.0', score: 99999, accuracy: 1, achievedAt: NOW },
  }, { upsert: true });
  const res = await submitRun(db, player, body('quick-sort', 1, itemsOf(1).map((it) => quickAnswer(it, 'special'))), NOW);
  // A first play on this layout replaces the old best, but is not a "new best" for the player.
  assert.deepEqual(res.best, { score: res.score, isNew: false });
  const [best] = db.collection('bests')._all();
  assert.equal(best.dataVersion, data.version);
});
