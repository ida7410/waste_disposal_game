// POST /api/results (SPEC.md 14.5): the client sends what the player did; the
// server re-scores it with the game's own modules and never trusts a score.
import { randomUUID } from 'node:crypto';
import { ApiError } from './http.js';
import { gameData, levelItems, MODES, DATA_VERSION } from './game-data.js';
import { createItemState, applyAction, needsEmptying } from '../../js/state.js';
import { scoreSort, scorePrep, scoreQuestions, accuracy, totalScore } from '../../js/scoring.js';
import { startWalk, answerWalk, currentPrompt } from '../../js/flow.js';
import { recordPlayDay, torontoDay, isoWeek } from '../../js/streak.js';

export const MIN_MS = 400;
export const RUNS_PER_PLAYER_PER_HOUR = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MAX_ACTIONS = 20;
const MAX_WALK = 30;

const invalid = (message) => new ApiError(422, 'invalid_run', message);

/** Shape checks: 400 for a malformed body, 409 if the game data has changed. */
export function checkBody(body) {
  const bad = (message) => new ApiError(400, 'invalid_body', message);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Body must be a JSON object.');
  if (typeof body.runId !== 'string' || !UUID.test(body.runId)) throw bad('runId must be a UUID.');
  if (!MODES.includes(body.mode)) throw bad(`mode must be one of ${MODES.join(', ')}.`);
  if (!Number.isInteger(body.level) || !gameData.levels.includes(body.level)) throw bad('Unknown level.');
  if (body.dataVersion !== DATA_VERSION) {
    throw new ApiError(409, 'stale_data', `This server scores data version ${DATA_VERSION}.`);
  }
  if (!Array.isArray(body.answers) || body.answers.length > 100) throw bad('answers must be an array.');
  for (const a of body.answers) {
    if (!a || typeof a !== 'object' || typeof a.itemId !== 'string') throw bad('Each answer needs an itemId.');
    if (typeof a.ms !== 'number' || !Number.isFinite(a.ms) || a.ms < 0) throw bad('Each answer needs ms.');
  }
}

/** Every item of the level exactly once (carried items still appear once). */
export function checkCoverage(level, answers) {
  const expected = new Set(levelItems(level).map((it) => it.id));
  const seen = new Set();
  for (const a of answers) {
    if (!expected.has(a.itemId)) throw invalid(`"${a.itemId}" is not in level ${level}.`);
    if (seen.has(a.itemId)) throw invalid(`"${a.itemId}" is answered twice.`);
    seen.add(a.itemId);
  }
  if (seen.size !== expected.size) throw invalid(`Level ${level} has ${expected.size} items; ${seen.size} answered.`);
}

function scoreQuick(item, a) {
  if (typeof a.bin !== 'string') throw invalid(`"${item.id}": bin is missing.`);
  return scoreSort(item, a.bin);
}

/** Replay the actions in order; one that can't apply makes the whole run invalid. */
function scorePrepAnswer(item, a) {
  const actions = a.actions ?? [];
  if (!Array.isArray(actions) || actions.length > MAX_ACTIONS || !actions.every((x) => typeof x === 'string')) {
    throw invalid(`"${item.id}": actions must be a short list of action ids.`);
  }
  const noops = a.noops ?? 0;
  if (!Number.isInteger(noops) || noops < 0 || noops > 50) throw invalid(`"${item.id}": noops must be a small whole number.`);
  let state = createItemState(item);
  for (const action of actions) {
    const out = applyAction(state, action);
    if (!out.changed) throw invalid(`"${item.id}": "${action}" can't be done at that point.`);
    state = out.state;
  }
  const gaveUp = a.gaveUp === true;
  if (gaveUp && !needsEmptying(state)) throw invalid(`"${item.id}": nothing to empty, so it can't be given up.`);
  if (!gaveUp && typeof a.bin !== 'string') throw invalid(`"${item.id}": bin is missing.`);
  return scorePrep(item, state, a.bin ?? null, { gaveUp, actionsUsed: actions.length + noops });
}

/** Replay every answer in order; each must answer the node the game was showing. */
function scoreAskAnswer(item, a) {
  const steps = a.walk;
  if (!Array.isArray(steps) || !steps.length || steps.length > MAX_WALK) throw invalid(`"${item.id}": walk is missing.`);
  let walk = startWalk(gameData.flow, item);
  for (const step of steps) {
    const prompt = currentPrompt(gameData.flow, walk);
    if (!prompt || step?.node !== prompt.node.id) throw invalid(`"${item.id}": walk doesn't follow the questions.`);
    if (!prompt.options.some((o) => o.answer === step.answer)) throw invalid(`"${item.id}": "${step.answer}" isn't an answer to ${step.node}.`);
    walk = answerWalk(gameData.flow, walk, step.answer);
  }
  if (!walk.done) throw invalid(`"${item.id}": walk stops before the end.`);
  return scoreQuestions(walk);
}

const SCORERS = { 'quick-sort': scoreQuick, 'prep-sort': scorePrepAnswer, 'ask-questions': scoreAskAnswer };

/** Re-score a run. Pure apart from reading the bundled game data. Throws 422 on anything off. */
export function rescoreRun(body) {
  checkCoverage(body.level, body.answers);
  if (body.answers.some((a) => a.ms < MIN_MS)) {
    throw new ApiError(422, 'too_fast', `Each item takes at least ${MIN_MS} ms.`);
  }
  const results = body.answers.map((a) => {
    const item = gameData.itemById.get(a.itemId);
    const r = SCORERS[body.mode](item, a);
    return { itemId: item.id, outcome: r.outcome ?? (r.correct ? 'correct' : 'wrong'), correct: r.correct, points: r.points, ms: Math.round(a.ms) };
  });
  return {
    score: totalScore(results),
    accuracy: accuracy(results),
    correct: results.filter((r) => r.correct).length,
    total: results.length,
    items: results,
  };
}

// ---- Ranks (SPEC.md 14.7): best score; ties by accuracy, then who got there first ----

const better = (a, b) => a.score > b.score
  || (a.score === b.score && (a.accuracy > b.accuracy
    || (a.accuracy === b.accuracy && a.at < b.at)));

function rankOf(mine, others) {
  return 1 + others.filter((o) => better(o, mine)).length;
}

/** Store the run, update streak and best, and return the response (SPEC.md 14.5 step 6). */
export async function submitRun(db, player, body, now) {
  checkBody(body);
  const results = db.collection('results');

  // Same runId again: the stored answer, counted once.
  const existing = await results.findOne({ playerId: player._id, runId: body.runId });
  if (existing) return existing.response;

  const limits = db.collection('limits');
  const limitId = `runs:${player._id}:${now.toISOString().slice(0, 13)}`;
  const used = (await limits.findOne({ _id: limitId }))?.count ?? 0;
  if (used >= RUNS_PER_PLAYER_PER_HOUR) throw new ApiError(429, 'rate_limited', 'Too many runs this hour. Try again later.');

  const run = rescoreRun(body);
  const day = torontoDay(now);
  const week = isoWeek(day);
  const test = player.kind === 'test';

  const streak = recordPlayDay(player.streak, day);
  await db.collection('players').updateOne({ _id: player._id }, { $set: { streak, lastSeenAt: now } });

  const best = await updateBest(db, player, body, run, now, test);
  const rank = test ? { week: null, all: null } : await ranks(db, player, body, run, week, now);

  const response = {
    score: run.score, accuracy: run.accuracy, correct: run.correct, total: run.total,
    streak: { current: streak.current, best: streak.best, lastDay: streak.lastDay },
    best, rank,
  };
  try {
    await results.insertOne({
      _id: randomUUID(), playerId: player._id, runId: body.runId, mode: body.mode, level: body.level,
      dataVersion: body.dataVersion, score: run.score, accuracy: run.accuracy, correct: run.correct,
      total: run.total, items: run.items, day, week, test, createdAt: now, response,
    });
  } catch (e) {
    // Two copies of the same run at once: the first one stored wins.
    if (e?.code === 11000) return (await results.findOne({ playerId: player._id, runId: body.runId })).response;
    throw e;
  }
  await limits.updateOne(
    { _id: limitId },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000) } },
    { upsert: true },
  );
  return response;
}

async function updateBest(db, player, body, run, now, test) {
  const bests = db.collection('bests');
  const id = `${player._id}:${body.mode}:${body.level}`;
  const prev = await bests.findOne({ _id: id });
  const isNew = !prev || better({ ...run, at: now }, { score: prev.score, accuracy: prev.accuracy, at: prev.achievedAt });
  if (isNew) {
    await bests.updateOne({ _id: id }, {
      $set: {
        playerId: player._id, nickname: player.nickname ?? null, mode: body.mode, level: body.level,
        score: run.score, accuracy: run.accuracy, achievedAt: now, test,
      },
    }, { upsert: true });
  }
  return { score: isNew ? run.score : prev.score, isNew };
}

async function ranks(db, player, body, run, week, now) {
  // All time: everyone's best on this mode and level (test accounts left out).
  const allBests = (await db.collection('bests').find({ mode: body.mode, level: body.level }).toArray())
    .filter((b) => !b.test)
    .map((b) => ({ playerId: b.playerId, score: b.score, accuracy: b.accuracy, at: b.achievedAt }));
  const mineAll = allBests.find((b) => b.playerId === player._id);
  const all = rankOf(mineAll, allBests.filter((b) => b.playerId !== player._id));

  // This week: each player's best run since Monday, including this one.
  const weekRuns = (await db.collection('results').find({ mode: body.mode, level: body.level, week }).toArray())
    .filter((r) => !r.test)
    .map((r) => ({ playerId: r.playerId, score: r.score, accuracy: r.accuracy, at: r.createdAt }));
  weekRuns.push({ playerId: player._id, score: run.score, accuracy: run.accuracy, at: now });
  const bestBy = new Map();
  for (const r of weekRuns) {
    const cur = bestBy.get(r.playerId);
    if (!cur || better(r, cur)) bestBy.set(r.playerId, r);
  }
  const mineWeek = bestBy.get(player._id);
  bestBy.delete(player._id);
  return { week: rankOf(mineWeek, [...bestBy.values()]), all };
}
