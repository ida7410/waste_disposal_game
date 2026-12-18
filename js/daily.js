// Today's sort (SPEC.md 17.1, 16.6): five items, the same for everyone on a
// Toronto date. No DOM, no storage except the small "done today" marker, so the
// server can rebuild the same five from the day alone.
import { torontoDay } from './streak.js';
import { saveRun, loadRun } from './run-save.js';
import { layoutOf } from './levels.js';
import { shuffled } from './round.js';

export const DAILY_SIZE = 5;
export const DAILY_KEY = 'sortright.daily.v1';
const MIN_BINS = 3;

// FNV-1a hash of the day key, and a small seeded generator (mulberry32).
function seedOf(text) {
  let h = 0x811c9dc5;
  for (const ch of text) {
    h ^= ch.codePointAt(0);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

function generator(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Verified items with no prep steps (17.1).
const isPool = (it) => it && it.verified === true && Array.isArray(it.steps) && it.steps.length === 0;

// The rules for the five: enough different bins, and at least one harder (Level 3 or 4) item.
function fits(five) {
  return new Set(five.map((it) => it.bin)).size >= MIN_BINS && five.some((it) => it.level >= 3);
}

/**
 * The five items for a Toronto day key ('YYYY-MM-DD'). Item 1 is the item of the day;
 * the rest follow. Same day, same five, same order, on every device and on the server.
 */
export function dailyItems(items, day) {
  // Sorted by id first, so the result never depends on the order of the data file.
  const pool = items.filter(isPool).sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  const rng = generator(seedOf(day));
  for (let attempt = 0; attempt < 100; attempt++) {
    const five = shuffled(pool, rng).slice(0, DAILY_SIZE);
    if (five.length === DAILY_SIZE && fits(five)) return five;
  }
  throw new Error(`Today's sort could not be built for ${day}.`);
}

// ---- The "done today" marker (device only; keyed to the Toronto date) ----

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * Remember that today's sort is done on this device: set when it finishes, or when the
 * server says it was counted. `result` ({ score, correct, total }) is shown on the Home
 * card; it's a display copy only (the server keeps the score).
 */
export function markDailyDone(now = new Date(), store = defaultStore(), result = null) {
  const day = torontoDay(now);
  const prior = dailyResult(now, store);
  const kept = result ?? prior;
  try {
    store?.setItem(DAILY_KEY, JSON.stringify({ day, ...(kept ? { score: kept.score, correct: kept.correct, total: kept.total, marks: kept.marks ?? null } : {}) }));
  } catch {
    // Storage blocked: Home offers the sort again; the server still counts it once.
  }
}

/** Today's result on this device ({ score, correct, total }), or null if not known. */
export function dailyResult(now = new Date(), store = defaultStore()) {
  try {
    const m = JSON.parse(store?.getItem(DAILY_KEY) ?? 'null');
    if (m?.day !== torontoDay(now) || typeof m.score !== 'number') return null;
    // The marks are the one record of each item; when they are stored, the count comes from them,
    // so "5 of 5" and the ticks can never disagree.
    if (Array.isArray(m.marks)) {
      return { score: m.score, correct: m.marks.filter(Boolean).length, total: m.marks.length, marks: m.marks };
    }
    return { score: m.score, correct: m.correct, total: m.total, marks: null };
  } catch {
    return null;
  }
}

/** Today's result as stored: score, count and marks, all from one summary (Home reads them back together). */
export function dailyRecord(summary) {
  return { score: summary.score, correct: summary.correct, total: summary.total, marks: summary.marks };
}

/** True if today's sort is done on this device. The marker is ignored from the next Toronto day. */
export function isDailyDone(now = new Date(), store = defaultStore()) {
  try {
    const m = JSON.parse(store?.getItem(DAILY_KEY) ?? 'null');
    return m?.day === torontoDay(now);
  } catch {
    return false;
  }
}

// ---- The item of the day from the embed card (16.6, E1) ----

export const DAILY_CHOICES = 3;

/**
 * The card's three bins for one of today's items (16.6): the item's bin and two others, picked from the day and the
 * item so a reload shows the same three, in the same shuffled order, and the right bin moves from item to item.
 * `bins` is data.bins.
 */
export function dailyChoices(bins, item, day) {
  const rng = generator(seedOf(`${day}:${item.id}:choices`));
  const right = bins.find((b) => b.id === item.bin);
  const others = shuffled(bins.filter((b) => b.id !== item.bin), rng).slice(0, DAILY_CHOICES - 1);
  return shuffled([right, ...others].filter(Boolean), rng);
}

/**
 * Start today's saved run with item 1 already answered, so the card's answer counts
 * when the player finishes Today's sort in the full game. Returns false (and changes
 * nothing) if the answer isn't today's item 1 or a run for today is already saved.
 * `firstAnswer` is a quick-sort answer: { itemId, ms, bin, correct, ... } as in round.js.
 */
export function seedDailyRun(items, firstAnswer, { now = new Date(), dataVersion, store } = {}) {
  const day = torontoDay(now);
  const five = dailyItems(items, day);
  if (firstAnswer?.itemId !== five[0].id) return false;
  if (loadRun({ now, layout: layoutOf(dataVersion), store })?.mode === 'daily') return false;
  return saveRun({
    mode: 'daily',
    day,
    dataVersion,
    itemIds: five.map((it) => it.id),
    results: [firstAnswer],
    startedAt: now.toISOString(),
  }, { now, store });
}
