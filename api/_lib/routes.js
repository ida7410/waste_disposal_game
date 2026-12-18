// Route handlers (SPEC.md 14.9). Each is `async (req, deps) => response`;
// the files in /api only wire HTTP to these (see vercel.js).
import { ApiError, json } from './http.js';
import { hashIp, requirePlayer } from './auth.js';
import { createAnonymousPlayer, deletePlayer, streakOf } from './players.js';
import { checkNickname } from './nickname.js';
import { streakForDisplay, torontoDay } from '../../js/streak.js';
import { DATA_VERSION } from './game-data.js';
import { submitRun } from './results.js';
import { pointsSummary } from './points.js';
import { rebuildFromRuns } from '../../js/book.js';
import { parseQuery, leaderboardBody } from './leaderboard.js';
import { bearerToken, hashToken } from './auth.js';

export { DATA_VERSION };

/** GET /api/health: { ok, dataVersion }, after checking the database answers. */
export async function healthRoute(req, deps) {
  let db;
  try {
    db = await deps.getDb();
    await db.command({ ping: 1 });
  } catch (e) {
    if (e instanceof ApiError) throw e;
    deps.log?.(`health: database unreachable (${e?.name ?? 'Error'})`);
    throw new ApiError(503, 'db_unavailable', 'The database is not reachable.');
  }
  return json(200, { ok: true, name: 'Sortify', dataVersion: DATA_VERSION });
}

/** POST /api/players: create an anonymous player; the token is returned only here. */
export async function createPlayerRoute(req, deps) {
  const db = await deps.getDb();
  const out = await createAnonymousPlayer(db, { now: deps.now(), ipHash: hashIp(req.ip), group: req.body?.group });
  return json(201, out);
}

/**
 * /api/players/me (SPEC.md 14.9):
 * GET    this player, with the streak after the "alive" rule (server's Toronto day)
 * PATCH  { nickname } to set it, or null / "" to clear it (14.4)
 * DELETE the player, their results and bests (14.8)
 */
export async function meRoute(req, deps) {
  const db = await deps.getDb();
  const now = deps.now();
  const player = await requirePlayer(db, req.headers, now);

  if (req.method === 'DELETE') {
    await deletePlayer(db, player._id);
    return json(200, { deleted: true });
  }
  if (req.method === 'PATCH') {
    if (!req.body || typeof req.body !== 'object' || !('nickname' in req.body)) {
      throw new ApiError(400, 'invalid_body', 'Send { nickname }.');
    }
    const nickname = checkNickname(req.body.nickname);
    await db.collection('players').updateOne({ _id: player._id }, { $set: { nickname } });
    // Leaderboards read the nickname from bests, so keep them in step.
    await db.collection('bests').updateMany({ playerId: player._id }, { $set: { nickname } });
    player.nickname = nickname;
  }

  const streak = streakOf(player);
  const shown = streakForDisplay(streak, torontoDay(now));
  const bests = await db.collection('bests').find({ playerId: player._id }).toArray();
  return json(200, {
    playerId: player._id,
    kind: player.kind,
    group: player.group ?? null,
    nickname: player.nickname ?? null,
    streak: { current: shown.current, best: shown.best, lastDay: streak.lastDay ?? null },
    bests: bests.map((b) => ({ mode: b.mode, level: b.level, score: b.score, accuracy: b.accuracy })),
    points: await pointsSummary(db, player._id, torontoDay(now)),
  });
}

/** POST /api/results: re-score a finished level and store it (SPEC.md 14.5). */
export async function resultsRoute(req, deps) {
  const db = await deps.getDb();
  const now = deps.now();
  const player = await requirePlayer(db, req.headers, now);
  return json(200, await submitRun(db, player, req.body, now));
}

/**
 * GET /api/players/me/book (SPEC.md 14.9, 17.7): the sorting book, rebuilt from this
 * player's scored results. Called when the book opens, not on every Home visit.
 */
export async function bookRoute(req, deps) {
  const db = await deps.getDb();
  const player = await requirePlayer(db, req.headers, deps.now());
  const runs = await db.collection('results').find({ playerId: player._id }).toArray();
  const scored = runs.map((r) => ({ day: r.day, createdAt: new Date(r.createdAt).getTime(), items: r.items ?? [] }));
  return json(200, { book: rebuildFromRuns(scored) });
}

/**
 * GET /api/leaderboard?mode&level&period=week|all&limit (SPEC.md 14.7). Auth is optional:
 * a valid token adds "me"; a missing or unknown token is ignored.
 */
export async function leaderboardRoute(req, deps) {
  const q = parseQuery(req.query);
  const db = await deps.getDb();
  const bearer = bearerToken(req.headers);
  const player = bearer ? await db.collection('players').findOne({ tokenHash: hashToken(bearer) }) : null;
  return json(200, await leaderboardBody(db, q, { playerId: player?._id ?? null, now: deps.now() }));
}
