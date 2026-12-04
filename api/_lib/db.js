// MongoDB connection (SPEC.md 14.2): one MongoClient per function instance,
// cached in module scope and reused across requests (the free cluster has a
// low connection limit). The driver is loaded lazily, so tests and the
// in-memory dev server never need it installed.
import { ApiError } from './http.js';

let cached = null;

export function getDb(config) {
  if (!config.mongoUri) {
    return Promise.reject(new ApiError(503, 'not_configured', 'The database is not configured.'));
  }
  if (!cached) {
    cached = connect(config).catch((e) => {
      cached = null; // try again on the next request
      throw e;
    });
  }
  return cached;
}

async function connect(config) {
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(config.mongoUri, { maxPoolSize: 5, serverSelectionTimeoutMS: 5000 });
  await client.connect();
  const db = client.db(config.dbName);
  await ensureIndexes(db);
  return db;
}

/** Indexes from SPEC.md 14.8. Safe to run again (createIndex is idempotent). */
export async function ensureIndexes(db) {
  const players = db.collection('players');
  await players.createIndex({ tokenHash: 1 }, { unique: true });
  // Only host players have hostUserIdHash; a partial index keeps the rest out.
  await players.createIndex(
    { hostUserIdHash: 1 },
    { unique: true, partialFilterExpression: { hostUserIdHash: { $type: 'string' } } },
  );
  await players.createIndex({ kind: 1, label: 1 });
  await db.collection('limits').createIndex({ expiresAt: 1 }, { expireAfterSeconds: 0 });
  const results = db.collection('results');
  await results.createIndex({ playerId: 1, runId: 1 }, { unique: true });
  await results.createIndex({ mode: 1, level: 1, week: 1, score: -1 });
  await db.collection('bests').createIndex({ mode: 1, level: 1, score: -1, accuracy: -1, achievedAt: 1 });
}
