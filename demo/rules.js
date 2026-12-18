// When the demo host shows each Sortify entry point (SPEC 16.2 frequency rules). No DOM.
// `store` is anything with getItem/setItem/removeItem (localStorage in the page, a Map-backed stub in tests).
// Days are Toronto days, like the game's own daily rules (js/streak.js).
import { torontoDay, addDays, daysBetween } from '../js/streak.js';

const KEY = 'sortifyDemo.';
export const DEMO_KEYS = ['sessions', 'afterParkDay', 'notNow', 'pausedUntil', 'dailyHiddenDay'].map((k) => KEY + k);
const PAUSE_DAYS = 7;
const NOT_NOW_LIMIT = 2;

const read = (store, k) => store.getItem(KEY + k);
const write = (store, k, v) => store.setItem(KEY + k, String(v));

/**
 * A parking session just started. Counts it, then says whether entry point B ("After you park") shows.
 * Returns { show: true } or { show: false, why } with why one of 'first', 'today', 'paused'.
 */
export function afterParking(store, now = new Date()) {
  const day = torontoDay(now);
  const sessions = Number(read(store, 'sessions') ?? 0) + 1;
  write(store, 'sessions', sessions);
  if (sessions === 1) return { show: false, why: 'first' };
  if (read(store, 'afterParkDay') === day) return { show: false, why: 'today' };
  const paused = read(store, 'pausedUntil');
  if (paused && daysBetween(day, paused) > 0) return { show: false, why: 'paused' };
  write(store, 'afterParkDay', day);
  return { show: true };
}

/** "Not now" on B. Two in a row pause it for 7 days. Returns true when that pause starts. */
export function afterParkingNotNow(store, now = new Date()) {
  const count = Number(read(store, 'notNow') ?? 0) + 1;
  if (count >= NOT_NOW_LIMIT) {
    write(store, 'pausedUntil', addDays(torontoDay(now), PAUSE_DAYS));
    write(store, 'notNow', 0);
    return true;
  }
  write(store, 'notNow', count);
  return false;
}

/** "Play Sortify" on B breaks the run of "Not now". */
export function afterParkingPlay(store) {
  write(store, 'notNow', 0);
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
