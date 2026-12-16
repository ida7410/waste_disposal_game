// Hourly counters in the "limits" collection, shared by players.js and results.js.
// Keys never hold a raw IP (auth.js hashes it first).

/** The counter's id for this key in the current hour. */
export function hourKey(key, now) {
  return `${key}:${now.toISOString().slice(0, 13)}`;
}

/** How many events this counter holds. */
export async function usedCount(db, id) {
  return (await db.collection('limits').findOne({ _id: id }))?.count ?? 0;
}

/** Add one event; the counter is deleted two hours later (TTL index on expiresAt, db.js). */
export async function countEvent(db, id, now) {
  await db.collection('limits').updateOne(
    { _id: id },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(now.getTime() + 2 * 60 * 60 * 1000) } },
    { upsert: true },
  );
}
