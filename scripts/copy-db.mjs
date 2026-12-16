// Copy the game's data from one MongoDB cluster to another (e.g. to move it to
// another region), then set up the indexes on the new one. Run it once, while
// nobody is playing; anything saved after the copy stays only in the old cluster.
//
//   Put both connection strings in .env (git ignores it; never paste them anywhere):
//     OLD_MONGODB_URI=...   the cluster the game uses now
//     NEW_MONGODB_URI=...   the new, empty cluster
//   then:  npm install   and   node --env-file=.env scripts/copy-db.mjs
//
// The database name is DB_NAME (default "sortright") on both. It stops without
// copying if the new cluster already has data, so running it twice does no harm.
// Rate-limit counters ("limits") are not copied: they expire within two hours anyway.
import { readConfig } from '../api/_lib/config.js';
import { ensureIndexes } from '../api/_lib/db.js';

const { dbName } = readConfig(process.env);
const oldUri = process.env.OLD_MONGODB_URI ?? '';
const newUri = process.env.NEW_MONGODB_URI ?? '';
if (!oldUri || !newUri) {
  console.error('Set OLD_MONGODB_URI and NEW_MONGODB_URI in .env, then run: node --env-file=.env scripts/copy-db.mjs');
  process.exit(1);
}
if (oldUri === newUri) {
  console.error('OLD_MONGODB_URI and NEW_MONGODB_URI are the same. Nothing copied.');
  process.exit(1);
}

const SKIP = new Set(['limits']);
const BATCH = 500;
const { MongoClient } = await import('mongodb');
const from = new MongoClient(oldUri, { serverSelectionTimeoutMS: 10000 });
const to = new MongoClient(newUri, { serverSelectionTimeoutMS: 10000 });
try {
  await from.connect();
  await to.connect();
  const src = from.db(dbName);
  const dst = to.db(dbName);
  const names = (await src.listCollections({}, { nameOnly: true }).toArray())
    .map((c) => c.name).filter((n) => !n.startsWith('system.') && !SKIP.has(n));

  for (const name of names) {
    if (await dst.collection(name).estimatedDocumentCount() > 0) {
      console.error(`The new cluster already has documents in "${name}". Nothing copied.`);
      process.exit(1);
    }
  }
  for (const name of names) {
    let batch = [];
    let copied = 0;
    for await (const doc of src.collection(name).find({})) {
      batch.push(doc);
      if (batch.length === BATCH) {
        await dst.collection(name).insertMany(batch, { ordered: false });
        copied += batch.length;
        batch = [];
      }
    }
    if (batch.length) {
      await dst.collection(name).insertMany(batch, { ordered: false });
      copied += batch.length;
    }
    const total = await src.collection(name).countDocuments();
    console.log(`${name}: copied ${copied} of ${total}`);
  }
  await ensureIndexes(dst);
  console.log(`Done. Indexes are set up in the new "${dbName}" database.`);
} catch (e) {
  console.error(`The copy stopped (${e?.name ?? 'Error'}: ${e?.codeName ?? e?.code ?? 'see Atlas'}).`);
  process.exitCode = 1;
} finally {
  await from.close();
  await to.close();
}
