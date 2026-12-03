// Daily streak (SPEC.md 14.3). No DOM, no network.
// A "day" is the calendar date in Toronto as 'YYYY-MM-DD'. Day arithmetic is
// done on those strings as UTC dates, so clock changes (DST) can't shift a day.
// Storage is passed in (like progress.js), so the game works without it.

const KEY = 'sortright.streak.v1';
const TIME_ZONE = 'America/Toronto';
const DAY_MS = 24 * 60 * 60 * 1000;
const DAY_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

// 'en-CA' formats dates as YYYY-MM-DD.
const TORONTO_DATE = new Intl.DateTimeFormat('en-CA', {
  timeZone: TIME_ZONE, year: 'numeric', month: '2-digit', day: '2-digit',
});

/** Today's day key in Toronto, e.g. '2026-12-03'. */
export function torontoDay(date = new Date()) {
  return TORONTO_DATE.format(date);
}

function toUtcMs(day) {
  const [y, m, d] = day.split('-').map(Number);
  return Date.UTC(y, m - 1, d);
}

/** The day key `n` days after `day` (n may be negative). */
export function addDays(day, n) {
  return new Date(toUtcMs(day) + n * DAY_MS).toISOString().slice(0, 10);
}

/** Whole days from `a` to `b` (positive if b is later). */
export function daysBetween(a, b) {
  return Math.round((toUtcMs(b) - toUtcMs(a)) / DAY_MS);
}

/**
 * ISO week of a day key, e.g. '2026-W49'. Weeks run Monday to Sunday, so with
 * a Toronto day key this is the Toronto week used by weekly leaderboards.
 */
export function isoWeek(day) {
  const ms = toUtcMs(day);
  const weekday = (new Date(ms).getUTCDay() + 6) % 7; // Monday = 0
  const thursday = new Date(ms + (3 - weekday) * DAY_MS); // the week's Thursday decides its year
  const year = thursday.getUTCFullYear();
  const week = 1 + Math.floor((thursday.getTime() - Date.UTC(year, 0, 1)) / (7 * DAY_MS));
  return `${year}-W${String(week).padStart(2, '0')}`;
}

export function emptyStreak() {
  return { current: 0, best: 0, lastDay: null };
}

/**
 * Record that the player finished a level on `day` (SPEC.md 14.3):
 * same day as lastDay: no change; the next day: current + 1; any later
 * day or no lastDay: current = 1; best = max(best, current).
 * A day before lastDay (e.g. the device clock was set back) changes nothing.
 */
export function recordPlayDay(streak, day) {
  const s = streak ?? emptyStreak();
  if (!s.lastDay) return withBest({ ...s, current: 1, lastDay: day });
  const gap = daysBetween(s.lastDay, day);
  if (gap <= 0) return s;
  const current = gap === 1 ? s.current + 1 : 1;
  return withBest({ ...s, current, lastDay: day });
}

function withBest(s) {
  return { ...s, best: Math.max(s.best ?? 0, s.current) };
}

/** Alive if the last play was today or yesterday. */
export function isAlive(streak, today) {
  if (!streak?.lastDay) return false;
  const gap = daysBetween(streak.lastDay, today);
  return gap === 0 || gap === 1;
}

/** What to show: a streak that isn't alive shows 0 now, not at the next play. */
export function streakForDisplay(streak, today) {
  const s = streak ?? emptyStreak();
  return { current: isAlive(s, today) ? s.current : 0, best: s.best ?? 0, played: Boolean(s.lastDay) };
}

// ---- Storage (localStorage key sortright.streak.v1) ----

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

function isValid(s) {
  return s && typeof s === 'object'
    && Number.isInteger(s.current) && s.current >= 0
    && Number.isInteger(s.best) && s.best >= 0
    && (s.lastDay === null || (typeof s.lastDay === 'string' && DAY_PATTERN.test(s.lastDay)));
}

/** Stored streak, or a fresh one if storage is missing, blocked or corrupt. */
export function loadStreak(store = defaultStore()) {
  try {
    const raw = store?.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : null;
    return isValid(parsed) ? parsed : emptyStreak();
  } catch {
    return emptyStreak();
  }
}

export function saveStreak(streak, store = defaultStore()) {
  try {
    store?.setItem(KEY, JSON.stringify(streak));
    return true;
  } catch {
    return false;
  }
}

/** Convenience for the game: record a finished level now and save it. */
export function recordFinishedLevel(store = defaultStore(), now = new Date()) {
  const next = recordPlayDay(loadStreak(store), torontoDay(now));
  saveStreak(next, store);
  return next;
}
