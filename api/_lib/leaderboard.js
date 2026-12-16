// General leaderboards (SPEC.md 14.7): "score" (the sum of Today's sort scores, this
// Toronto week or all time) and "streaks" (the current daily streak, then the best).
// HTTP-free; the route is in routes.js. Only named players are listed. A player
// without a nickname still gets a rank ("me"), where they would sit.
import { ApiError } from './http.js';
import { LAYOUT } from './game-data.js';
import { isoWeek, torontoDay, streakForDisplay } from '../../js/streak.js';
import { layoutOf } from '../../js/levels.js';

export const CACHE_MS = 30_000;
const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
const BOARDS = ['score', 'streaks'];
const PERIODS = ['week', 'all'];

// Counted by the stored dataVersion, so records saved before any other field existed still count.
const inLayout = (doc) => layoutOf(doc.dataVersion) === LAYOUT;
const ms = (t) => new Date(t).getTime();
// Unnamed players come after named ones on a tie: a name always sorts ahead of no name.
const byName = (a, b) => {
  const an = a.nickname == null;
  const bn = b.nickname == null;
  if (an !== bn) return an ? 1 : -1;
  return String(a.nickname ?? '').localeCompare(String(b.nickname ?? ''));
};

// A place is for a player with something to show: points above 0, or a streak above 0.
const hasPlace = (board, c) => (board === 'score' ? c.points > 0 : c.current > 0);

// One cache per database (so tests stay apart): key -> { at, list }.
const caches = new WeakMap();

/** Best points first; ties go to whoever's last best was set first. */
function comparePoints(a, b) {
  return (b.points - a.points) || (ms(a.at) - ms(b.at));
}

/** Longest current streak first, then the best streak, then by name. */
function compareStreaks(a, b) {
  return (b.current - a.current) || (b.best - a.best) || byName(a, b);
}

const compareFor = (board) => (board === 'score' ? comparePoints : compareStreaks);

/** Checks the query string; throws 400 with a message a developer can act on. */
export function parseQuery(query = {}) {
  const bad = (message) => new ApiError(400, 'invalid_query', message);
  const board = query.board ?? 'score';
  if (!BOARDS.includes(board)) throw bad(`board must be one of ${BOARDS.join(', ')}.`);
  const period = query.period ?? 'week';
  if (!PERIODS.includes(period)) throw bad('period must be week or all.');
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw bad(`limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  // The streak board is always the current streak, so its period is not used.
  return { board, period: board === 'score' ? period : 'now', limit };
}

// Points, all time: the sum of every Today's sort score (SPEC.md 17.3).
async function pointsAll(db) {
  const runs = (await db.collection('results').find({ mode: 'daily' }).toArray()).filter(inLayout);
  return withNicknames(db, sumByPlayer(runs));
}

// Points, this week: the sum of this week's Today's sort scores (SPEC.md 17.3).
async function pointsWeek(db, week) {
  const runs = (await db.collection('results').find({ mode: 'daily', week }).toArray()).filter(inLayout);
  return withNicknames(db, sumByPlayer(runs));
}

// The player's nickname, from their player record (runs don't carry it): one query for everyone.
async function withNicknames(db, sums) {
  if (!sums.length) return [];
  const players = await db.collection('players').find({ _id: { $in: sums.map((p) => p.playerId) } }).toArray();
  const names = new Map(players.map((p) => [p._id, p.nickname ?? null]));
  return sums.map((p) => ({ ...p, nickname: names.get(p.playerId) ?? null }));
}

// Each player's total score, and when their latest run was (ties go to whoever got there first).
function sumByPlayer(runs) {
  const by = new Map();
  for (const r of runs) {
    const cur = by.get(r.playerId) ?? { playerId: r.playerId, nickname: null, points: 0, at: 0 };
    cur.points += r.score;
    cur.at = Math.max(cur.at, ms(r.createdAt));
    by.set(r.playerId, cur);
  }
  return [...by.values()];
}

// Streaks: every player's streak as it shows today (a streak not kept alive shows 0).
async function streaksNow(db, today) {
  const players = await db.collection('players').find({}).toArray();
  return players.map((p) => {
    const s = streakForDisplay(p.streak, today);
    return { playerId: p._id, nickname: p.nickname ?? null, current: s.current, best: s.best };
  });
}

/** Everyone's place material for this board, named or not. */
async function candidates(db, { board, period }, now) {
  if (board === 'streaks') return streaksNow(db, torontoDay(now));
  return period === 'week'
    ? pointsWeek(db, isoWeek(torontoDay(now)))
    : pointsAll(db);
}

// Boards are cached for CACHE_MS (SPEC.md 14.7).
async function cachedCandidates(db, q, now) {
  let cache = caches.get(db);
  if (!cache) {
    cache = new Map();
    caches.set(db, cache);
  }
  const week = q.board === 'score' && q.period === 'week' ? isoWeek(torontoDay(now)) : '';
  const key = [q.board, q.period, week, LAYOUT].join('|');
  const hit = cache.get(key);
  if (hit && now.getTime() - hit.at < CACHE_MS) return hit.list;
  const list = await candidates(db, q, now);
  cache.set(key, { at: now.getTime(), list });
  return list;
}

// Position among the listed (named) players: 1 + how many are strictly better.
// Works for a player without a nickname too: where they would sit.
function rankOf(board, list, mine) {
  const cmp = compareFor(board);
  const counted = list.filter((c) => typeof c.nickname === 'string' && hasPlace(board, c));
  return 1 + counted.filter((c) => cmp(c, mine) < 0).length;
}

// The row a board shows for one player: what the client needs.
const toEntry = (board, c, rank) => (board === 'score'
  ? { rank, nickname: c.nickname, score: c.points }
  : { rank, nickname: c.nickname, current: c.current, best: c.best });

const toMe = (board, c, rank) => (board === 'score'
  ? { rank, score: c.points }
  : { rank, current: c.current, best: c.best });

/** { board, period, entries, me } for GET /api/leaderboard. `playerId` is the signed-in player, or null. */
export async function leaderboardBody(db, q, { playerId = null, now }) {
  const list = await cachedCandidates(db, q, now);
  const cmp = compareFor(q.board);
  const named = list.filter((c) => typeof c.nickname === 'string' && hasPlace(q.board, c)).sort(cmp);
  const entries = named.slice(0, q.limit).map((c, i) => toEntry(q.board, c, i + 1));
  const mine = playerId ? list.find((c) => c.playerId === playerId) : null;
  return {
    board: q.board,
    period: q.period,
    entries,
    me: mine ? toMe(q.board, mine, rankOf(q.board, list, mine)) : null,
  };
}

/** A player's place on one board right after a run (no cache: they want to see it now). */
export async function rankFor(db, { board, period }, playerId, now) {
  const list = await candidates(db, { board, period }, now);
  const mine = list.find((c) => c.playerId === playerId);
  // No place with nothing to show: a 0 streak or a 0 score has no rank.
  if (!mine || !hasPlace(board, mine)) return null;
  return toMe(board, mine, rankOf(board, list, mine));
}
