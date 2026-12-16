// Scoring rules (SPEC.md 6). No DOM. The right answer always comes from the item data.
import { pendingSteps, contaminants } from './state.js';

// Round 25 (owner's choice): every item is worth 10 at most and no score is ever below 0.
// A wrong bin scores 0. In Bin Day, the right bin scores 10, minus 5 for each step missed and 1 for each wrong tap
// (a tool tap that did nothing; Read label is always free), never below 0. A wrong bin ignores the taps.
export const POINTS = Object.freeze({ correct: 10, wrong: 0, missedStep: 5, wrongTap: 1 });

// One "Empty" button does both pour and scrape, so a missed Empty counts as one step.
const STEP_GROUP = { pour: 'empty', scrape: 'empty' };

/** Steps the player missed, counted by button (pour and scrape are one Empty). */
export function missedStepCount(pending, dirt = []) {
  const groups = new Set(pending.map((s) => STEP_GROUP[s] ?? s));
  if (dirt.length) groups.add('empty');
  return groups.size;
}

/**
 * Score a Prep & Sort (Bin Day) answer. Bins check state, not just the item:
 * - wrong bin: 0 (the taps don't count)
 * - right bin but liquid/food/dirt left: a missed step + splash
 * - right bin, other steps left (lid off, ends not taped, label unread): a missed step each
 * - right bin, ready: correct
 * noops: tool taps that did nothing (Read label taps are never counted, js/modes/prep-sort.js).
 */
export function scorePrep(item, state, binId, { noops = 0 } = {}) {
  const pending = pendingSteps(item, state);
  const dirt = contaminants(state);
  const base = {
    itemId: item.id,
    chosenBin: binId,
    correctBin: item.bin,
    reason: item.reason,
    steps: Array.isArray(item.steps) ? item.steps : [],
    pending,
    contaminants: dirt,
    splash: false,
    wrongTaps: noops,
    correct: false,
  };
  if (binId !== item.bin) return { ...base, outcome: 'wrong', points: POINTS.wrong };
  const missed = missedStepCount(pending, dirt);
  base.missedSteps = missed;
  const points = Math.max(0, POINTS.correct - missed * POINTS.missedStep - noops * POINTS.wrongTap);
  if (dirt.length) return { ...base, outcome: 'contaminated', points, splash: true };
  if (pending.length) return { ...base, outcome: 'partial', points };
  return { ...base, outcome: 'correct', correct: true, points };
}

const WALK_POINTS = { correct: POINTS.correct, exception: POINTS.correct, 'later-chapter': POINTS.correct, 'gave-up': POINTS.correct, missed: POINTS.wrong };

/**
 * Score a finished Ask the Questions walk (js/flow.js): right leaf (or an
 * exception reached by good reasoning, a walk that stopped at a later chapter, or "can't empty it now") +10, a miss 0.
 * "Can't empty it now" is a right answer: Toronto says food and drink packaging that can't be emptied and
 * rinsed goes in the Garbage (round 18). Bin Day doesn't offer it (round 19).
 */
export function scoreQuestions(walk) {
  const { item } = walk;
  const correct = ['correct', 'exception', 'later-chapter', 'gave-up'].includes(walk.outcome);
  return {
    itemId: item.id,
    correctBin: item.bin,
    outcome: walk.outcome,
    correct,
    points: WALK_POINTS[walk.outcome] ?? 0,
    reason: item.reason,
    missedNode: walk.missed?.node.id ?? null,
    steps: Array.isArray(item.steps) ? item.steps : [],
  };
}

/** Score a Quick Sort answer: bin choice only, no state check. */
export function scoreSort(item, binId) {
  const correct = binId === item.bin;
  return {
    itemId: item.id,
    chosenBin: binId,
    correctBin: item.bin,
    correct,
    points: correct ? POINTS.correct : POINTS.wrong,
    reason: item.reason,
    steps: Array.isArray(item.steps) ? item.steps : [],
  };
}

/** Share of correct results, 0..1 (0 when empty). */
export function accuracy(results) {
  if (!results.length) return 0;
  return results.filter((r) => r.correct).length / results.length;
}

/** Running total that never drops below zero, so a rough start never shows a negative score. */
export function totalScore(results) {
  return results.reduce((sum, r) => Math.max(0, sum + r.points), 0);
}
