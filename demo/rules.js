// When the demo host shows each Sortify entry point (SPEC 16.2 frequency rules). No DOM.
// `store` is anything with getItem/setItem/removeItem (localStorage in the page, a Map-backed stub in tests).
// Days are Toronto days, like the game's own daily rules (js/streak.js).
// "After a session" (entry point B) has its own counters for each pretend app: 'park' (after you park) and
// 'ride' (after a bike ride), so each follows the 16.2 rules on its own.
import { torontoDay, addDays, daysBetween } from '../js/streak.js';

const KEY = 'sortifyDemo.';
const KINDS = ['park', 'ride'];
const PER_KIND = ['sessions', 'shownDay', 'notNow', 'pausedUntil'];
export const DEMO_KEYS = [...KINDS.flatMap((kind) => PER_KIND.map((k) => `${KEY}${kind}.${k}`)), `${KEY}dailyHiddenDay`];
const PAUSE_DAYS = 7;
const NOT_NOW_LIMIT = 2;

const read = (store, k) => store.getItem(KEY + k);
const write = (store, k, v) => store.setItem(KEY + k, String(v));

/**
 * A session of `kind` ('park' or 'ride') just started or ended. Counts it, then says whether entry point B shows.
 * Returns { show: true } or { show: false, why } with why one of 'first', 'today', 'paused'.
 */
export function afterSession(store, kind, now = new Date()) {
  const day = torontoDay(now);
  const sessions = Number(read(store, `${kind}.sessions`) ?? 0) + 1;
  write(store, `${kind}.sessions`, sessions);
  if (sessions === 1) return { show: false, why: 'first' };
  if (read(store, `${kind}.shownDay`) === day) return { show: false, why: 'today' };
  const paused = read(store, `${kind}.pausedUntil`);
  if (paused && daysBetween(day, paused) > 0) return { show: false, why: 'paused' };
  write(store, `${kind}.shownDay`, day);
  return { show: true };
}

/** "Not now" on B. Two in a row pause it for 7 days. Returns true when that pause starts. */
export function sessionNotNow(store, kind, now = new Date()) {
  const count = Number(read(store, `${kind}.notNow`) ?? 0) + 1;
  if (count >= NOT_NOW_LIMIT) {
    write(store, `${kind}.pausedUntil`, addDays(torontoDay(now), PAUSE_DAYS));
    write(store, `${kind}.notNow`, 0);
    return true;
  }
  write(store, `${kind}.notNow`, count);
  return false;
}

/** "Play Sortify" on B breaks the run of "Not now". */
export function sessionPlay(store, kind) {
  write(store, `${kind}.notNow`, 0);
}

/** Entry point A: ✕ hides the Item of the Day card until the next Toronto day. */
export function hideDailyCard(store, now = new Date()) {
  write(store, 'dailyHiddenDay', torontoDay(now));
}

export function dailyCardHidden(store, now = new Date()) {
  return read(store, 'dailyHiddenDay') === torontoDay(now);
}

/** Clears the demo's own rules only (never the game's sortright.* keys or the player). */
export function resetDemoRules(store) {
  for (const key of DEMO_KEYS) store.removeItem(key);
}
