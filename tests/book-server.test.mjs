// GET /api/players/me/book (SPEC.md 14.9, 17.7): the book rebuilt from results matches the device's. No network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { randomUUID } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createAnonymousPlayer } from '../api/_lib/players.js';
import { submitRun } from '../api/_lib/results.js';
import { bookRoute } from '../api/_lib/routes.js';
import { handle } from '../api/_lib/http.js';
import { readConfig } from '../api/_lib/config.js';
import { emptyBook, recordBookAnswer } from '../js/book.js';
import { levelItemsFor } from '../js/levels.js';
import { torontoDay } from '../js/streak.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const deps = (db, now) => ({ config: readConfig({}), getDb: async () => db, now: () => now, log: () => {} });

// Level 1 of Which Bin?: every item right, or every item in the wrong bin.
const answers = (good) => levelItemsFor(data, 'quick-sort', 1).map((it) => ({
  itemId: it.id, ms: 1200, bin: good ? it.bin : (it.bin === 'special' ? 'garbage' : 'special'),
}));

async function fetchBook(db, token, now) {
  return handle(bookRoute, { method: 'GET', headers: { authorization: `Bearer ${token}` } }, deps(db, now), { methods: ['GET'] });
}

test('the server\'s book matches the device\'s, for the same runs (a new device gets the same book)', async () => {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const { playerId, token } = await createAnonymousPlayer(db, { now: new Date(), ipHash: randomUUID() });
  const player = () => db.collection('players').findOne({ _id: playerId });
  const runs = [
    { when: new Date('2026-12-07T15:00:00Z'), good: true },
    { when: new Date('2026-12-08T15:00:00Z'), good: false },
    { when: new Date('2026-12-08T16:00:00Z'), good: true },
    { when: new Date('2026-12-09T15:00:00Z'), good: true },
  ];

  // The device copy: each answer as the game records it.
  let device = emptyBook();
  for (const run of runs) {
    const body = { runId: randomUUID(), mode: 'quick-sort', level: 1, dataVersion: data.version, answers: answers(run.good) };
    await submitRun(db, await player(), body, run.when);
    for (const a of body.answers) {
      device = recordBookAnswer(device, { itemId: a.itemId, correct: run.good }, { at: run.when.getTime(), day: torontoDay(run.when) });
    }
  }

  const res = await fetchBook(db, token, new Date('2026-12-09T20:00:00Z'));
  assert.equal(res.status, 200);
  assert.deepEqual(res.body.book, device);
});

test('a player with no runs has an empty book; a missing token is 401', async () => {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const { token } = await createAnonymousPlayer(db, { now: new Date(), ipHash: randomUUID() });
  const res = await fetchBook(db, token, new Date());
  assert.deepEqual(res.body.book, emptyBook());
  const none = await handle(bookRoute, { method: 'GET', headers: {} }, deps(db, new Date()), { methods: ['GET'] });
  assert.equal(none.status, 401);
});
