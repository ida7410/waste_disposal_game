// POST /api/results (SPEC.md 14.5): the client sends what the player did; the
// server re-scores it with the game's own modules and never trusts a score.
import { randomUUID } from 'node:crypto';
import { ApiError } from './http.js';
import { hourKey, usedCount, countEvent } from './limits.js';
import { gameData, levelItems, levelNumbers, dailyItemsFor, MODES, DATA_VERSION, LAYOUT } from './game-data.js';
import { layoutOf, learnGroups } from '../../js/levels.js';
import { rankFor } from './leaderboard.js';
import { awardRun, pointsSummary } from './points.js';
import { createItemState, applyAction } from '../../js/state.js';
import { scoreSort, scorePrep, scoreQuestions, accuracy, totalScore } from '../../js/scoring.js';
import { startWalk, answerWalk, currentPrompt } from '../../js/flow.js';
import { recordPlayDay, torontoDay, isoWeek } from '../../js/streak.js';
import { streakOf } from './players.js';

export const RUNS_PER_PLAYER_PER_HOUR = 30;
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
// Level modes, plus Today's sort (mode 'daily', no level).
const SUBMIT_MODES = [...MODES, 'daily'];
const MAX_ACTIONS = 20;
const MAX_WALK = 30;

const invalid = (message) => new ApiError(422, 'invalid_run', message);

// Today's sort is for today only (SPEC.md 17.1): anything else is stale.
const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** Shape checks: 400 for a malformed body, 409 if the game data has changed. */
function checkBody(body) {
  const bad = (message) => new ApiError(400, 'invalid_body', message);
  if (!body || typeof body !== 'object' || Array.isArray(body)) throw bad('Body must be a JSON object.');
  if (typeof body.runId !== 'string' || !UUID.test(body.runId)) throw bad('runId must be a UUID.');
  if (!SUBMIT_MODES.includes(body.mode)) throw bad(`mode must be one of ${SUBMIT_MODES.join(', ')}.`);
  if (body.mode === 'daily') {
    if (typeof body.day !== 'string' || !DAY.test(body.day)) throw bad('day must be a YYYY-MM-DD date.');
  } else if (!Number.isInteger(body.level) || !levelNumbers(body.mode).includes(body.level)) {
    throw bad('Unknown level.');
  }
  if (body.dataVersion !== DATA_VERSION) {
    throw new ApiError(409, 'stale_data', `This server scores data version ${DATA_VERSION}.`);
  }
  if (!Array.isArray(body.answers) || body.answers.length > 100) throw bad('answers must be an array.');
  for (const a of body.answers) {
    if (!a || typeof a !== 'object' || typeof a.itemId !== 'string') throw bad('Each answer needs an itemId.');
    if (typeof a.ms !== 'number' || !Number.isFinite(a.ms) || a.ms < 0) throw bad('Each answer needs ms.');
  }
}

/** Every item of the run exactly once (carried items still appear once). */
function checkCoverage(expected, label, answers) {
  const ids = new Set(expected.map((it) => it.id));
  const seen = new Set();
  for (const a of answers) {
    if (!ids.has(a.itemId)) throw invalid(`"${a.itemId}" is not in ${label}.`);
    if (seen.has(a.itemId)) throw invalid(`"${a.itemId}" is answered twice.`);
    seen.add(a.itemId);
  }
  if (seen.size !== ids.size) throw invalid(`${label} has ${ids.size} items; ${seen.size} answered.`);
}

/**
 * Learn the Rules (SPEC.md 7.2): one item from each group of the level, each group once. The client picks which;
 * every pick scores the same (+10 per item).
 */
function checkGroupCoverage(levelItemsList, label, answers) {
  const groups = learnGroups(levelItemsList);
  const groupOf = new Map();
  groups.forEach((g, i) => g.forEach((it) => groupOf.set(it.id, i)));
  const seen = new Set();
  for (const a of answers) {
    if (!groupOf.has(a.itemId)) throw invalid(`"${a.itemId}" is not in ${label}.`);
    const g = groupOf.get(a.itemId);
    if (seen.has(g)) throw invalid(`"${a.itemId}" repeats a group of ${label}.`);
    seen.add(g);
  }
  if (seen.size !== groups.length) throw invalid(`${label} has ${groups.length} groups; ${seen.size} answered.`);
}

/** The items a run must cover: today's five for a daily run, else the level's items. */
function expectedItems(body) {
  return body.mode === 'daily' ? dailyItemsFor(body.day) : levelItems(body.mode, body.level);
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
  // Bin Day has no "Can't empty it now" since 0.4.0 (round 19): the sink is right there.
  if (a.gaveUp !== undefined) throw invalid(`"${item.id}": "Can't empty it now" isn't part of Bin Day.`);
  if (typeof a.bin !== 'string') throw invalid(`"${item.id}": bin is missing.`);
  return scorePrep(item, state, a.bin, { noops });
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

// Today's sort is answered like Which Bin? (17.1).
const SCORERS = { 'quick-sort': scoreQuick, daily: scoreQuick, 'prep-sort': scorePrepAnswer, 'ask-questions': scoreAskAnswer };

/** Re-score a run. Pure apart from reading the bundled game data. Throws 422 on anything off. */
function rescoreRun(body) {
  const label = body.mode === 'daily' ? "Today's sort" : `Level ${body.level}`;
  if (body.mode === 'ask-questions') checkGroupCoverage(expectedItems(body), label, body.answers);
  else checkCoverage(expectedItems(body), label, body.answers);
  // No time limit (owner's decision): ms is only stored, to see where people hesitate.
  const results = body.answers.map((a) => {
    const item = gameData.itemById.get(a.itemId);
    const r = SCORERS[body.mode](item, a, body.level);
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

// A better result: higher score; ties by accuracy, then whoever got there first.
const better = (a, b) => a.score > b.score
  || (a.score === b.score && (a.accuracy > b.accuracy
    || (a.accuracy === b.accuracy && a.at < b.at)));

/** Store the run, update streak and best, and return the response (SPEC.md 14.5 step 6). */
/** Today's sort is for today only (17.1). Checked after the runId lookup, so a retry still gets its stored result. */
function checkDay(body, now) {
  if (body.mode === 'daily' && body.day !== torontoDay(now)) {
    throw new ApiError(409, 'stale_day', "That was yesterday's sort. Today's is ready.");
  }
}

export async function submitRun(db, player, body, now) {
  checkBody(body);
  const results = db.collection('results');

  // Same runId again: the stored answer, counted once.
  const existing = await results.findOne({ playerId: player._id, runId: body.runId });
  if (existing) return existing.response;
  checkDay(body, now);

  const limitId = hourKey(`runs:${player._id}`, now);
  if ((await usedCount(db, limitId)) >= RUNS_PER_PLAYER_PER_HOUR) throw new ApiError(429, 'rate_limited', 'Too many runs this hour. Try again later.');

  const run = rescoreRun(body);
  const daily = body.mode === 'daily';
  // Today's sort counts the streak for its own day; a level run leaves the streak alone (14.3).
  const day = daily ? body.day : torontoDay(now);
  const week = isoWeek(day);
  const streak = daily ? recordPlayDay(streakOf(player), body.day) : streakOf(player);

  // One Today's sort a day is enforced by the _id itself: a second run for the same
  // player and day is a duplicate key, whatever the timing (SPEC.md 17.1).
  const doc = {
    _id: daily ? `${player._id}:daily:${day}` : randomUUID(),
    playerId: player._id, runId: body.runId, mode: body.mode, level: daily ? null : body.level,
    day, dataVersion: body.dataVersion, score: run.score, accuracy: run.accuracy, correct: run.correct,
    total: run.total, items: run.items, group: player.group ?? null, week, createdAt: now,
    response: { score: run.score, accuracy: run.accuracy, correct: run.correct, total: run.total, streak, best: null, points: { awarded: [], balance: null } },
  };
  try {
    await results.insertOne(doc);
  } catch (e) {
    if (e?.code !== 11000) throw e;
    // The same run sent twice at once: the first one stored wins.
    const same = await results.findOne({ playerId: player._id, runId: body.runId });
    if (same) return same.response;
    // Another run for this day got there first.
    if (daily) throw new ApiError(409, 'already_played', "Today's sort is already counted.");
    throw e;
  }

  await db.collection('players').updateOne({ _id: player._id }, { $set: daily ? { streak, streakLayout: LAYOUT, lastSeenAt: now } : { lastSeenAt: now } });
  // Today's sort is one run a day, so it has no best of its own; the boards sum the days (17.3).
  const best = daily ? null : await updateBest(db, player, body, run, now);
  await countEvent(db, limitId, now);
  // Ranks (SPEC.md 14.7) are worked out after the run is stored, so it counts; kept with the response.
  const rank = {
    score: {
      week: await rankFor(db, { board: 'score', period: 'week' }, player._id, now),
      all: await rankFor(db, { board: 'score', period: 'all' }, player._id, now),
    },
    streak: await rankFor(db, { board: 'streaks', period: 'now' }, player._id, now),
  };
  // Sortify points (17.2): paid once per key, however often this run is sent.
  const awarded = await awardRun(db, {
    playerId: player._id,
    now,
    run: {
      isDaily: daily, day, mode: body.mode, level: body.level, accuracy: run.accuracy,
      perfect: run.correct === run.total, streakCurrent: streak.current,
    },
  });
  const balance = (await pointsSummary(db, player._id, day)).balance;
  const full = { ...doc.response, best, rank, points: { awarded, balance } };
  await results.updateOne({ _id: doc._id }, { $set: { response: full } });
  return full;
}

async function updateBest(db, player, body, run, now) {
  const bests = db.collection('bests');
  const id = `${player._id}:${body.mode}:${body.level}`;
  const prev = await bests.findOne({ _id: id });
  const sameLayout = prev && layoutOf(prev.dataVersion) === layoutOf(body.dataVersion);
  // A new best only beats an earlier best for this layout; a first play is not a "new best".
  const beatEarlier = Boolean(prev) && sameLayout
    && better({ ...run, at: now }, { score: prev.score, accuracy: prev.accuracy, at: prev.achievedAt });
  const stored = !prev || !sameLayout || beatEarlier;
  if (stored) {
    await bests.updateOne({ _id: id }, {
      $set: {
        playerId: player._id, nickname: player.nickname ?? null, mode: body.mode, level: body.level,
        dataVersion: body.dataVersion, score: run.score, accuracy: run.accuracy, achievedAt: now,
      },
    }, { upsert: true });
  }
  return { score: stored ? run.score : prev.score, isNew: beatEarlier };
}

