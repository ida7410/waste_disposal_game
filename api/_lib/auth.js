// The one auth helper (SPEC.md 14.4, 14.9). Every way of signing in
// (anonymous, test access code, later host sign-in) ends in the same Bearer
// token. Only sha256(token) is stored; tokens are never logged.
import { createHash, randomBytes } from 'node:crypto';
import { ApiError } from './http.js';

const TOKEN_PATTERN = /^[A-Za-z0-9_-]{20,200}$/;

/** 32 random bytes, base64url (43 characters). */
export function newToken() {
  return randomBytes(32).toString('base64url');
}

export function hashToken(token) {
  return createHash('sha256').update(token).digest('hex');
}

/** For rate limits: a hash, never the IP itself. */
export function hashIp(ip) {
  return createHash('sha256').update(`sortright-ip:${ip ?? 'unknown'}`).digest('hex').slice(0, 32);
}

/** The token from `Authorization: Bearer <token>`, or null if missing or malformed. */
export function bearerToken(headers) {
  const m = /^Bearer\s+(\S+)$/i.exec(headers?.authorization ?? '');
  return m && TOKEN_PATTERN.test(m[1]) ? m[1] : null;
}

/** The signed-in player, or a 401. Also notes when they were last seen. */
export async function requirePlayer(db, headers, now) {
  const token = bearerToken(headers);
  if (!token) throw new ApiError(401, 'unauthorized', 'Missing or invalid token.');
  const players = db.collection('players');
  const player = await players.findOne({ tokenHash: hashToken(token) });
  if (!player) throw new ApiError(401, 'unauthorized', 'Missing or invalid token.');
  await players.updateOne({ _id: player._id }, { $set: { lastSeenAt: now } });
  return player;
}
