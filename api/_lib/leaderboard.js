// General leaderboards (SPEC.md 14.7): "points" (the sum of each level's best score,
// this Toronto week or all time) and "streaks" (the current daily streak, then the best).
// HTTP-free; the route is in routes.js. Only named players are listed. A player
// without a nickname still gets a rank ("me"), where they would sit.
import { ApiError } from './http.js';
import { LAYOUT } from './game-data.js';
import { isoWeek, torontoDay, streakForDisplay } from '../../js/streak.js';
import { layoutOf } from '../../js/levels.js';

export const CACHE_MS = 30_000;
export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const BOARDS = ['points', 'streaks'];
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
const hasPlace = (board, c) => (board === 'points' ? c.points > 0 : c.current > 0);

// One cache per database (so tests stay apart): key -> { at, list }.
const caches = new WeakMap();

/** Best points first; ties go to whoever's last best was set first. */
export function comparePoints(a, b) {
  return (b.points - a.points) || (ms(a.at) - ms(b.at));
}

/** Longest current streak first, then the best streak, then by name. */
export function compareStreaks(a, b) {
  return (b.current - a.current) || (b.best - a.best) || byName(a, b);
}

const compareFor = (board) => (board === 'points' ? comparePoints : compareStreaks);

/** Checks the query string; throws 400 with a message a developer can act on. */
export function parseQuery(query = {}) {
  const bad = (message) => new ApiError(400, 'invalid_query', message);
  const board = query.board ?? 'points';
  if (!BOARDS.includes(board)) throw bad(`board must be one of ${BOARDS.join(', ')}.`);
  const period = query.period ?? 'week';
  if (!PERIODS.includes(period)) throw bad('period must be week or all.');
  const limit = query.limit === undefined ? DEFAULT_LIMIT : Number(query.limit);
  if (!Number.isInteger(limit) || limit < 1 || limit > MAX_LIMIT) throw bad(`limit must be a whole number from 1 to ${MAX_LIMIT}.`);
  // The streak board is always the current streak, so its period is not used.
  return { board, period: board === 'points' ? period : 'now', limit };
}

// Points, all time: the sum of the player's bests (one per level) in this layout.
async function pointsAll(db) {
  const bests = (await db.collection('bests').find({}).toArray()).filter(inLayout);
  const by = new Map();
  for (const b of bests) {
    const cur = by.get(b.playerId) ?? { playerId: b.playerId, nickname: null, points: 0, at: 0 };
    cur.points += b.score;
    cur.at = Math.max(cur.at, ms(b.achievedAt));
    cur.nickname = cur.nickname ?? b.nickname ?? null;
    by.set(b.playerId, cur);
  }
  return [...by.values()];
}

// Points, this week: each level's best run this week, summed per player.
async function pointsWeek(db, week) {
  const runs = (await db.collection('results').find({ week }).toArray()).filter(inLayout);
  const best = new Map(); // playerId -> level key -> run
  for (const r of runs) {
    const levels = best.get(r.playerId) ?? new Map();
    const key = `${r.mode}:${r.level}`;
    const prev = levels.get(key);
    if (!prev || r.score > prev.score) levels.set(key, r);
    best.set(r.playerId, levels);
  }
  const ids = [...best.keys()];
  const players = await Promise.all(ids.map((id) => db.collection('players').findOne({ _id: id })));
  return ids.map((id, i) => {
    const levels = [...best.get(id).values()];
    return {
      playerId: id,
      nickname: players[i]?.nickname ?? null,
      points: levels.reduce((n, r) => n + r.score, 0),
      at: Math.max(...levels.map((r) => ms(r.createdAt))),
    };
  });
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
export async function candidates(db, { board, period }, now) {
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
  const week = q.board === 'points' && q.period === 'week' ? isoWeek(torontoDay(now)) : '';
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
const toEntry = (board, c, rank) => (board === 'points'
  ? { rank, nickname: c.nickname, points: c.points }
  : { rank, nickname: c.nickname, current: c.current, best: c.best });

const toMe = (board, c, rank) => (board === 'points'
  ? { rank, points: c.points }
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
  return mine ? toMe(board, mine, rankOf(board, list, mine)) : null;
}
