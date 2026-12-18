// Players (SPEC.md 14.4, 14.8). Pure functions taking a db.
// Every device gets an anonymous player (e.g. on scanning a venue's QR code),
// optionally tagged with the QR link's group.
import { randomUUID } from 'node:crypto';
import { ApiError } from './http.js';
import { hourKey, usedCount, countEvent } from './limits.js';
import { newToken, hashToken } from './auth.js';
import { emptyStreak } from '../../js/streak.js';
import { LAYOUT } from './game-data.js';
import { cleanGroup } from '../../js/group.js';

/**
 * The player's streak on this data version (SPEC.md 14.3): a streak kept on an older version
 * starts over, as the score boards do (14.7), so the streak and the score always count the same days.
 */
export function streakOf(player) {
  return player?.streakLayout === LAYOUT && player.streak ? player.streak : emptyStreak();
}

// High on purpose: a whole venue can share one Wi-Fi address. This only
// stops a script from creating players in bulk.
export const NEW_PLAYERS_PER_IP_PER_HOUR = 1000;

/** Count an event per key per hour; throws 429 once `max` is passed. */
async function checkRate(db, key, max, now) {
  const id = hourKey(key, now);
  await countEvent(db, id, now);
  if ((await usedCount(db, id)) > max) throw new ApiError(429, 'rate_limited', 'Too many requests. Try again later.');
}

/**
 * POST /api/players: a new anonymous player, returned with its token once.
 * Only sha256(token) is stored.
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
  await db.collection('points').deleteMany({ playerId });
  await db.collection('players').deleteOne({ _id: playerId });
}
