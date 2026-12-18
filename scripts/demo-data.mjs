// Demo data for showing off the leaderboards: made-up players with nicknames, their
// Today's sort runs over the last three weeks and their streaks, all on the current data
// version, so the score boards (this week, all time) and the streak board look full and agree.
// Every demo document has `demo: true`, so `remove` takes them all out again; real players
// are never touched. Scores follow the game's rules: 10 per right item, 0 per wrong one.
//
//   node --env-file=.env scripts/demo-data.mjs add --yes      (adds, or replaces, the demo data)
//   node --env-file=.env scripts/demo-data.mjs remove --yes   (deletes every demo document)
//
// Without --yes it only says what it would do. Needs `npm install`. Never prints MONGODB_URI.
import { pathToFileURL } from 'node:url';
import { randomUUID } from 'node:crypto';
import { readConfig } from '../api/_lib/config.js';
import { gameData, dailyItemsFor, DATA_VERSION, LAYOUT } from '../api/_lib/game-data.js';
import { checkNickname } from '../api/_lib/nickname.js';
import { newToken, hashToken } from '../api/_lib/auth.js';
import { scoreSort, accuracy, totalScore } from '../js/scoring.js';
import { addDays, emptyStreak, isoWeek, recordPlayDay, torontoDay } from '../js/streak.js';

export const DEMO_DAYS = 21;
const HOUR = 60 * 60 * 1000;

// Nickname, how often they get an item right, how often they play, and whether their
// streak runs up to today ('today'), up to yesterday ('yesterday') or has lapsed ('lapsed').
const PLAYERS = [
  ['BlueBinBoss', 0.95, 1, 'today'],
  ['CompostQueen', 0.9, 1, 'yesterday'],
  ['GreenThumb', 0.85, 0.9, 'today'],
  ['SortSquad', 0.8, 0.85, 'today'],
  ['RecycleRex', 0.9, 0.7, 'yesterday'],
  ['LeafLover', 0.75, 0.9, 'today'],
  ['TidyTiger', 0.7, 0.8, 'lapsed'],
  ['EcoOtter', 0.85, 0.6, 'yesterday'],
  ['BinWizard', 0.95, 0.5, 'today'],
  ['CanCrusher', 0.6, 0.85, 'today'],
  ['PaperPanda', 0.7, 0.6, 'lapsed'],
  ['TrashTalker', 0.55, 0.7, 'yesterday'],
  ['ZeroWasteZed', 0.9, 0.4, 'lapsed'],
  ['MapleSorter', 0.65, 0.5, 'today'],
  ['RinseRepeat', 0.8, 0.3, 'lapsed'],
];

// A small seeded random generator (mulberry32), so the demo looks the same every time.
function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// The days one player played, oldest first, ending as their streak pattern says.
function playDays(today, habit, ends, rng) {
  const days = [];
  const last = ends === 'today' ? 0 : ends === 'yesterday' ? 1 : 3 + Math.floor(rng() * 4);
  for (let back = DEMO_DAYS - 1; back > last; back--) if (rng() < habit) days.push(addDays(today, -back));
  // A run of days up to the last day, so most players have a streak worth showing.
  const run = 2 + Math.floor(rng() * 5);
  for (let back = last + run - 1; back >= last; back--) {
    const day = addDays(today, -back);
    if (!days.includes(day)) days.push(day);
  }
  return days.sort();
}

// When a run was played: some time that Toronto day, and never after `now`.
function playedAt(day, today, now, rng) {
  if (day === today) {
    const at = new Date(now.getTime() - Math.floor(rng() * 30 + 1) * 60 * 1000);
    return torontoDay(at) === today ? at : now;
  }
  // Toronto is 5 hours behind UTC in winter: 9 am to 8 pm there is 14:00 to 01:00 UTC.
  return new Date(Date.parse(`${day}T14:00:00Z`) + Math.floor(rng() * 11) * HOUR);
}

/** The demo players and their Today's sort runs, built for `now` (nothing is written). */
export function buildDemo(now) {
  const today = torontoDay(now);
  const players = [];
  const results = [];
  PLAYERS.forEach(([name, skill, habit, ends], i) => {
    const rng = seeded(i + 1);
    const playerId = `demo-${String(i + 1).padStart(2, '0')}`;
    let streak = emptyStreak();
    let lastSeenAt = null;
    const days = playDays(today, habit, ends, rng);
    for (const day of days) {
      const scored = dailyItemsFor(day).map((item) => {
        const right = rng() < skill;
        const wrongBin = gameData.bins.find((b) => b.id !== item.bin).id;
        return { r: scoreSort(item, right ? item.bin : wrongBin), ms: 1500 + Math.floor(rng() * 4000) };
      });
      const items = scored.map(({ r, ms }) => ({ itemId: r.itemId, outcome: r.correct ? 'correct' : 'wrong', correct: r.correct, points: r.points, ms }));
      const createdAt = playedAt(day, today, now, rng);
      const score = totalScore(items);
      streak = recordPlayDay(streak, day);
      lastSeenAt = createdAt;
      results.push({
        _id: `${playerId}:daily:${day}`, demo: true, playerId, runId: randomUUID(), mode: 'daily', level: null,
        day, dataVersion: DATA_VERSION, score, accuracy: accuracy(items), correct: items.filter((x) => x.correct).length,
        total: items.length, items, group: null, week: isoWeek(day), createdAt,
        response: { score, accuracy: accuracy(items), correct: items.filter((x) => x.correct).length, total: items.length, streak, best: null },
      });
    }
    players.push({
      _id: playerId, demo: true, tokenHash: hashToken(newToken()), kind: 'anonymous', group: null,
      nickname: checkNickname(name), createdAt: new Date(results.find((r) => r.playerId === playerId).createdAt.getTime() - HOUR),
      lastSeenAt, streak, streakLayout: LAYOUT,
    });
  });
  return { players, results };
}

/** Takes every demo document out (real players are never touched). */
export async function removeDemo(db) {
  const results = await db.collection('results').deleteMany({ demo: true });
  const players = await db.collection('players').deleteMany({ demo: true });
  return { players: players.deletedCount, results: results.deletedCount };
}

/** Adds the demo data, replacing any demo data already there. */
export async function addDemo(db, now) {
  await removeDemo(db);
  const { players, results } = buildDemo(now);
  for (const p of players) await db.collection('players').insertOne(p);
  for (const r of results) await db.collection('results').insertOne(r);
  return { players: players.length, results: results.length };
}

async function main(argv) {
  const command = argv[0];
  const yes = argv.includes('--yes');
  if (command !== 'add' && command !== 'remove') {
    console.error('Use: node --env-file=.env scripts/demo-data.mjs add|remove --yes');
    process.exit(1);
  }
  const config = readConfig(process.env);
  if (!yes) {
    const plan = command === 'add'
      ? (() => { const d = buildDemo(new Date()); return `add ${d.players.length} demo players and ${d.results.length} Today's sort runs`; })()
      : 'delete every demo player and demo run';
    console.log(`This would ${plan} in the "${config.dbName}" database. Nothing was changed. Run it again with --yes to do it.`);
    return;
  }
  if (!config.mongoUri) {
    console.error('MONGODB_URI is not set. Put it in .env (git ignores it) and run: node --env-file=.env scripts/demo-data.mjs ' + command + ' --yes');
    process.exit(1);
  }
  const { MongoClient } = await import('mongodb');
  const client = new MongoClient(config.mongoUri, { serverSelectionTimeoutMS: 10000 });
  try {
    await client.connect();
    const db = client.db(config.dbName);
    if (command === 'add') {
      const n = await addDemo(db, new Date());
      console.log(`Added ${n.players} demo players and ${n.results} Today's sort runs to "${config.dbName}".`);
    } else {
      const n = await removeDemo(db);
      console.log(`Removed ${n.players} demo players and ${n.results} demo runs from "${config.dbName}".`);
    }
  } catch (e) {
    console.error(`Could not ${command} the demo data (${e?.name ?? 'Error'}).`);
    process.exitCode = 1;
  } finally {
    await client.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) await main(process.argv.slice(2));
