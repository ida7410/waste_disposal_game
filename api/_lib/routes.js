// Route handlers (SPEC.md 14.9). Each is `async (req, deps) => response`;
// the files in /api only wire HTTP to these (see vercel.js).
import { ApiError, json } from './http.js';
import { hashIp, requirePlayer } from './auth.js';
import { createAnonymousPlayer } from './players.js';
import { streakForDisplay, torontoDay } from '../../js/streak.js';
import { DATA_VERSION } from './game-data.js';
import { submitRun } from './results.js';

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
  return json(200, { ok: true, dataVersion: DATA_VERSION });
}

/** POST /api/players: create an anonymous player; the token is returned only here. */
export async function createPlayerRoute(req, deps) {
  const db = await deps.getDb();
  const out = await createAnonymousPlayer(db, { now: deps.now(), ipHash: hashIp(req.ip) });
  return json(201, out);
}

/**
 * GET /api/players/me: who this token belongs to. Also how a test access code
 * is checked (SPEC.md 14.4, way 2). The streak gets the "alive" rule on the
 * server's Toronto day.
 */
export async function meRoute(req, deps) {
  const db = await deps.getDb();
  const now = deps.now();
  const player = await requirePlayer(db, req.headers, now);
  const shown = streakForDisplay(player.streak, torontoDay(now));
  const bests = await db.collection('bests').find({ playerId: player._id }).toArray();
  return json(200, {
    playerId: player._id,
    kind: player.kind,
    label: player.label ?? null,
    nickname: player.nickname ?? null,
    streak: { current: shown.current, best: shown.best, lastDay: player.streak?.lastDay ?? null },
    bests: bests.map((b) => ({ mode: b.mode, level: b.level, score: b.score, accuracy: b.accuracy })),
  });
}

/** POST /api/results: re-score a finished level and store it (SPEC.md 14.5). */
export async function resultsRoute(req, deps) {
  const db = await deps.getDb();
  const now = deps.now();
  const player = await requirePlayer(db, req.headers, now);
  return json(200, await submitRun(db, player, req.body, now));
}
