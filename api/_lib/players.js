// Players (SPEC.md 14.4, 14.8). Pure functions taking a db.
// kind: 'anonymous' (stand-alone game), 'test' (access code from
// scripts/create-test-player.mjs), 'host' (later: host sign-in, O6).
import { randomUUID } from 'node:crypto';
import { ApiError } from './http.js';
import { newToken, hashToken } from './auth.js';
import { emptyStreak } from '../../js/streak.js';

export const NEW_PLAYERS_PER_IP_PER_HOUR = 5;
const LABEL_PATTERN = /^[A-Za-z0-9][A-Za-z0-9 _-]{0,30}[A-Za-z0-9]$/;

/**
 * Insert a player and return its token once. The token itself is never stored.
 * Non-host players leave hostUserIdHash out (not null), so its unique index ignores them.
 */
async function insertPlayer(db, { kind, label = null, now }) {
  const playerId = randomUUID();
  const token = newToken();
  await db.collection('players').insertOne({
    _id: playerId,
    tokenHash: hashToken(token),
    kind,
    label,
    nickname: null,
    createdAt: now,
    lastSeenAt: now,
    streak: emptyStreak(),
  });
  return { playerId, token };
}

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

/** POST /api/players: a new anonymous player (at most 5 per IP per hour). */
export async function createAnonymousPlayer(db, { now, ipHash }) {
  await checkRate(db, `new-player:${ipHash}`, NEW_PLAYERS_PER_IP_PER_HOUR, now);
  return insertPlayer(db, { kind: 'anonymous', now });
}

export function validLabel(label) {
  return typeof label === 'string' && LABEL_PATTERN.test(label.trim());
}

/** Test account for scripts/create-test-player.mjs. Labels are unique among test accounts. */
export async function createTestPlayer(db, { label, now }) {
  const clean = typeof label === 'string' ? label.trim() : '';
  if (!validLabel(clean)) {
    throw new ApiError(400, 'invalid_label', 'Label: 2-32 letters, digits, spaces, _ or -, e.g. "Tester A".');
  }
  const existing = await db.collection('players').findOne({ kind: 'test', label: clean });
  if (existing) throw new ApiError(409, 'label_taken', `A test account called "${clean}" already exists.`);
  return insertPlayer(db, { kind: 'test', label: clean, now });
}

/** Delete a test account and everything stored for it. Returns false if there was none. */
export async function revokeTestPlayer(db, label) {
  const player = await db.collection('players').findOne({ kind: 'test', label: String(label).trim() });
  if (!player) return false;
  await db.collection('players').deleteOne({ _id: player._id });
  await db.collection('results').deleteMany({ playerId: player._id });
  await db.collection('bests').deleteMany({ playerId: player._id });
  return true;
}

/** Test accounts by label (never tokens). */
export async function listTestPlayers(db) {
  const docs = await db.collection('players').find({ kind: 'test' }).sort({ createdAt: 1 }).toArray();
  return docs.map((p) => ({ label: p.label, playerId: p._id, createdAt: p.createdAt, lastSeenAt: p.lastSeenAt }));
}
