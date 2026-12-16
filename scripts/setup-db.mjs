// Create the database indexes once (SPEC.md 14.8). Run it again after adding an index
// to ensureIndexes in api/_lib/db.js; running it twice is harmless.
//
//   node --env-file=.env scripts/setup-db.mjs    (needs `npm install`; never prints MONGODB_URI)
import { readConfig } from '../api/_lib/config.js';
import { ensureIndexes } from '../api/_lib/db.js';

const config = readConfig(process.env);
if (!config.mongoUri) {
  console.error('MONGODB_URI is not set. Put it in .env (git ignores it) and run: node --env-file=.env scripts/setup-db.mjs');
  process.exit(1);
}
const { MongoClient } = await import('mongodb');
const client = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
try {
  await client.connect();
  await ensureIndexes(client.db(config.dbName));
  console.log(`Indexes are set up in the "${config.dbName}" database.`);
} catch (e) {
  console.error(`Could not set up the indexes (${e?.name ?? 'Error'}).`);
  process.exitCode = 1;
} finally {
  await client.close();
}
