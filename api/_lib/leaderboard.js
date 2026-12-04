// Leaderboards (SPEC.md 14.7): the best score per player for one mode and level,
// this week (Toronto Monday to Sunday) or all time. HTTP-free; the route is in routes.js.
// Only runs and bests in the current data layout count, and only players with a
// nickname are listed. A player without a nickname still gets a rank ("me").
import { ApiError } from './http.js';
import { levelNumbers, MODES, LAYOUT } from './game-data.js';
import { isoWeek, torontoDay } from '../../js/streak.js';
import { layoutOf } from '../../js/levels.js';

// Counted by the stored dataVersion, so records saved before any other field existed still count.
const inLayout = (doc) => layoutOf(doc.dataVersion) === LAYOUT;

export const CACHE_MS = 30_000;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
const PERIODS = ['week', 'all'];

// One cache per database (so tests stay apart): key -> { at, list }.
const caches = new WeakMap();

const ms = (t) => new Date(t).getTime();

/** Best first: higher score, then higher accuracy, then whoever reached it first. */
export function compareEntries(a, b) {
  return (b.score - a.score) || (b.accuracy - a.accuracy) || (ms(a.achievedAt) - ms(b.achievedAt));
}

/** Checks the query string; throws 400 with a message a developer can act on. */
export function parseQuery(query = {}) {
  const bad = (message) => new ApiError(400, 'invalid_query', message);
  if (!MODES.includes(query.mode)) throw bad(`mode must be one of ${MODES.join(', ')}.`);
  const level = Number(query.level);
  if (!Number.isInteger(level) || !levelNumbers(query.mode).includes(level)) throw bad('Unknown level for this mode.');
  const period = query.period ?? 'all';
  if (!PERIODS.includes(period)) throw bad('period must be week or all.');
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw bad(`limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  return { mode: query.mode, level, period, limit };
}

// All time: one best per player, kept in `bests` (its nickname is kept there too).
async function allCandidates(db, mode, level) {
  const bests = (await db.collection('bests').find({ mode, level }).toArray()).filter(inLayout);
  return bests.map((b) => ({
    playerId: b.playerId, nickname: b.nickname ?? null, score: b.score, accuracy: b.accuracy, achievedAt: b.achievedAt,
  }));
}

// This week: each player's best run in the week, from `results` (stored with the Toronto week).
async function weekCandidates(db, mode, level, week) {
  const runs = (await db.collection('results').find({ mode, level, week }).toArray()).filter(inLayout);
  const best = new Map();
  for (const r of runs) {
    const c = { playerId: r.playerId, score: r.score, accuracy: r.accuracy, achievedAt: r.createdAt };
    const prev = best.get(r.playerId);
    if (!prev || compareEntries(c, prev) < 0) best.set(r.playerId, c);
  }
  const ids = [...best.keys()];
  const players = await Promise.all(ids.map((id) => db.collection('players').findOne({ _id: id })));
  return ids.map((id, i) => ({ ...best.get(id), nickname: players[i]?.nickname ?? null }));
}

/** Every player's best on this board, named or not, in no particular order. */
export async function candidates(db, { mode, level, period }, now) {
  return period === 'week'
    ? weekCandidates(db, mode, level, isoWeek(torontoDay(now)))
    : allCandidates(db, mode, level);
}

// The board for the leaderboard screen is cached for CACHE_MS (SPEC.md 14.7).
async function cachedCandidates(db, q, now) {
  let cache = caches.get(db);
  if (!cache) {
    cache = new Map();
    caches.set(db, cache);
  }
  const week = q.period === 'week' ? isoWeek(torontoDay(now)) : '';
  const key = [q.mode, q.level, q.period, week, LAYOUT].join('|');
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < CACHE_MS) return hit.list;
  const list = await candidates(db, q, now);
  cache.set(key, { at: now.getTime(), list });
  return list;
}

// Position among the listed (named) players: 1 + how many are strictly better.
// Works for a player without a nickname too: where they would sit.
function rankOf(list, mine) {
  return 1 + list.filter((c) => typeof c.nickname === 'string' && compareEntries(c, mine) < 0).length;
}

/** { entries, me } for GET /api/leaderboard. `playerId` is the signed-in player, or null. */
export async function leaderboardBody(db, q, { playerId = null, now }) {
  const list = await cachedCandidates(db, q, now);
  const named = list.filter((c) => typeof c.nickname === 'string').sort(compareEntries);
  const entries = named.slice(0, q.limit).map((c, i) => ({
    rank: i + 1, nickname: c.nickname, score: c.score, accuracy: c.accuracy,
  }));
  const mine = playerId ? list.find((c) => c.playerId === playerId) : null;
  return { entries, me: mine ? { rank: rankOf(list, mine), score: mine.score } : null };
}

/** A player's rank on one board right after a run (no cache: they want to see it now). */
export async function rankFor(db, { mode, level, period }, playerId, now) {
  const list = await candidates(db, { mode, level, period }, now);
  const mine = list.find((c) => c.playerId === playerId);
  return mine ? { rank: rankOf(list, mine), score: mine.score } : null;
}
