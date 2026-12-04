// Players (SPEC.md 14.4, 14.8). Pure functions taking a db.
// Every device gets an anonymous player (e.g. on scanning a venue's QR code),
// optionally tagged with the QR link's group. kind 'host' comes later (O6).
import { randomUUID } from 'node:crypto';
import { ApiError } from './http.js';
import { newToken, hashToken } from './auth.js';
import { emptyStreak } from '../../js/streak.js';
import { cleanGroup } from '../../js/group.js';

// High on purpose: a whole venue can share one Wi-Fi address. This only
// stops a script from creating players in bulk.
export const NEW_PLAYERS_PER_IP_PER_HOUR = 1000;

/** Count an event per key per hour; throws 429 once `max` is passed. */
export async function checkRate(db, key, max, now) {
  const hour = now.toISOString().slice(0, 13);
  const id = `${key}:${hour}`;
  const limits = db.collection('limits');
  await limits.updateOne(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000) } },
    { upsert: true },
  );
  const doc = await limits.findOne({ _id: id });
  if ((doc?.count ?? 0) > max) throw new ApiError(429, 'rate_limited', 'Too many requests. Try again later.');
}

/**
 * POST /api/players: a new anonymous player, returned with its token once.
 * Only sha256(token) is stored. Non-host players leave hostUserIdHash out (not
 * null), so its unique index ignores them.
 */
export async function createAnonymousPlayer(db, { now, ipHash, group = null }) {
  await checkRate(db, `new-player:${ipHash}`, NEW_PLAYERS_PER_IP_PER_HOUR, now);
  const playerId = randomUUID();
  const token = newToken();
  await db.collection('players').insertOne({
    _id: playerId,
    tokenHash: hashToken(token),
    kind: 'anonymous',
    group: cleanGroup(group),
    nickname: null,
    createdAt: now,
    lastSeenAt: now,
    streak: emptyStreak(),
  });
  return { playerId, token };
}

/** DELETE /api/players/me: the player, their results and bests (SPEC.md 14.8). */
export async function deletePlayer(db, playerId) {
  await db.collection('results').deleteMany({ playerId });
  await db.collection('bests').deleteMany({ playerId });
  await db.collection('players').deleteOne({ _id: playerId });
}
