// Create, list or revoke test accounts (SPEC.md 14.4, way 2).
// Needs MONGODB_URI in the environment (never pass it on the command line,
// never commit it) and `npm install` for the MongoDB driver.
//
//   node scripts/create-test-player.mjs "Tester A"      create; prints the access code ONCE
//   node scripts/create-test-player.mjs --list          labels only, never codes
//   node scripts/create-test-player.mjs --revoke "Tester A"
//
// Keep access codes in a password manager. Anyone with a code can play as that tester.
import { readConfig } from '../api/_lib/config.js';
import { getDb, ensureIndexes } from '../api/_lib/db.js';
import { createTestPlayer, revokeTestPlayer, listTestPlayers } from '../api/_lib/players.js';
import { ApiError, redact } from '../api/_lib/http.js';

const [arg1, arg2] = process.argv.slice(2);
const USAGE = 'Usage: node scripts/create-test-player.mjs "Tester A" | --list | --revoke "Tester A"';

async function main() {
  if (!arg1 || arg1 === '--help') {
    console.log(USAGE);
    return 0;
  }
  const config = readConfig();
  if (!config.mongoUri) {
    console.error('MONGODB_URI is not set. Set it in your shell for this command only; never commit it.');
    return 1;
  }
  const db = await getDb(config);
  await ensureIndexes(db);

  if (arg1 === '--list') {
    const list = await listTestPlayers(db);
    if (!list.length) console.log('No test accounts.');
    for (const p of list) console.log(`${p.label}  (created ${p.createdAt.toISOString().slice(0, 10)}, last seen ${p.lastSeenAt.toISOString().slice(0, 10)})`);
    return 0;
  }
  if (arg1 === '--revoke') {
    if (!arg2) {
      console.error(USAGE);
      return 1;
    }
    const gone = await revokeTestPlayer(db, arg2);
    console.log(gone ? `Revoked "${arg2}". Its access code no longer works.` : `No test account called "${arg2}".`);
    return gone ? 0 : 1;
  }

  const { token } = await createTestPlayer(db, { label: arg1, now: new Date() });
  console.log(`Created test account "${arg1.trim()}".`);
  console.log('');
  console.log(`  Access code: ${token}`);
  console.log('');
  console.log('This is shown only once. Save it in a password manager; it cannot be recovered.');
  console.log('In the game: Home > "Use a test account" > paste the code.');
  return 0;
}

main()
  .then((code) => process.exit(code))
  .catch((e) => {
    console.error(e instanceof ApiError ? e.message : redact(`Failed: ${e?.message ?? e}`));
    process.exit(1);
  });
