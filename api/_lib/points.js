// Sortify points (SPEC.md 17.2): the ledger and the awards for one accepted run.
// Every award has a deterministic _id (`<playerId>:<key>`), so a repeated award is a
// duplicate key and is never paid twice, even when requests race.
import { levelNumbers, REWARDS } from './game-data.js';
import { CLEARED_ACCURACY } from '../../js/recommend.js';

const CAPPED = ['daily', 'dailyPerfect', 'replay']; // the kinds that count toward dailyCap
const STEP_MODES = ['quick-sort', 'prep-sort', 'ask-questions'];

/**
 * Pay one award if it hasn't been paid. Returns 'paid', 'duplicate' (already paid)
 * or 'capped' (the day's cap is used up). `awarded` collects what was paid.
 */
async function pay(db, ctx, key, kind, amount, capped) {
  const { playerId, day, now, rewards, awarded } = ctx;
  let amt = amount;
  if (capped) {
    const today = await db.collection('points').find({ playerId, day }).toArray();
    const used = today.filter((e) => CAPPED.includes(e.kind)).reduce((n, e) => n + e.amount, 0);
    amt = Math.min(amt, Math.max(0, rewards.dailyCap - used));
    if (amt === 0) return 'capped';
  }
  try {
    await db.collection('points').insertOne({ _id: `${playerId}:${key}`, playerId, kind, amount: amt, day, createdAt: now });
  } catch (e) {
    if (e?.code === 11000) return 'duplicate';
    throw e;
  }
  awarded.push({ kind, amount: amt });
  return 'paid';
}

const exists = async (db, playerId, key) => Boolean(await db.collection('points').findOne({ _id: `${playerId}:${key}` }));

/**
 * The awards one accepted run earns, paid in order. `run`: { isDaily, day, mode, level,
 * accuracy, perfect, streakCurrent }. Returns [{ kind, amount }] actually paid.
 */
export async function awardRun(db, { playerId, now, run, rewards = REWARDS }) {
  const ctx = { playerId, day: run.day, now, rewards, awarded: [] };

  if (run.isDaily) {
    await pay(db, ctx, `daily:${run.day}`, 'daily', rewards.daily, true);
    if (run.perfect) await pay(db, ctx, `dailyPerfect:${run.day}`, 'dailyPerfect', rewards.dailyPerfect, true);
    // Streak bonuses repeat each time the streak reaches a multiple, once a day (17.2).
    const c = run.streakCurrent;
    if (c > 0 && c % rewards.streak7Step === 0) await pay(db, ctx, `streak7:${run.day}`, 'streak7', rewards.streak7, false);
    if (c > 0 && c % rewards.streak30Step === 0) await pay(db, ctx, `streak30:${run.day}`, 'streak30', rewards.streak30, false);
    return ctx.awarded;
  }

  // A level run. Clearing (≥70%) pays the one-time bonuses; a run that pays none of them is a replay.
  const first = [];
  if (run.accuracy >= CLEARED_ACCURACY) {
    if (await pay(db, ctx, `levelFirst:${run.mode}:${run.level}`, 'levelFirst', rewards.levelFirst, false) === 'paid') {
      first.push('levelFirst');
    }
    if (await stepCleared(db, playerId, run.mode)
      && await pay(db, ctx, `stepFirst:${run.mode}`, 'stepFirst', rewards.stepFirst, false) === 'paid') {
      first.push('stepFirst');
    }
    if (await allStepsCleared(db, playerId)
      && await pay(db, ctx, 'course', 'course', rewards.course, false) === 'paid') {
      first.push('course');
    }
  }
  // Replays (17.2): a run at 70% or more that earns no one-time bonus. Up to replayPerDay a day.
  if (first.length === 0 && run.accuracy >= CLEARED_ACCURACY) {
    // A key already used is skipped; the cap stops it.
    for (let n = 1; n <= rewards.replayPerDay; n++) {
      const r = await pay(db, ctx, `replay:${run.day}:${n}`, 'replay', rewards.replay, true);
      if (r !== 'duplicate') break;
    }
  }
  return ctx.awarded;
}

// A step is cleared when each of its levels or chapters has its levelFirst.
async function stepCleared(db, playerId, mode) {
  for (const level of levelNumbers(mode)) {
    if (!await exists(db, playerId, `levelFirst:${mode}:${level}`)) return false;
  }
  return true;
}

async function allStepsCleared(db, playerId) {
  for (const mode of STEP_MODES) {
    if (!await exists(db, playerId, `stepFirst:${mode}`)) return false;
  }
  return true;
}

/** The player's balance, today's total, and the last 10 entries, newest first (17.2). */
export async function pointsSummary(db, playerId, day) {
  const all = await db.collection('points').find({ playerId }).toArray();
  const balance = all.reduce((n, e) => n + e.amount, 0);
  const today = all.filter((e) => e.day === day).reduce((n, e) => n + e.amount, 0);
  const history = [...all]
    .sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt))
    .slice(0, 10)
    .map((e) => ({ kind: e.kind, amount: e.amount, day: e.day }));
  return { balance, today, history };
}
