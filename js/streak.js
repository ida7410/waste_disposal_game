// Daily streak rules (SPEC.md 14.3, 14.6). No DOM, no network, no storage:
// the streak lives on the server, which calls these with its own clock.
// A "day" is the calendar date in Toronto as 'YYYY-MM-DD'. Day arithmetic is
// done on those strings as UTC dates, so clock changes (DST) can't shift a day.

const TIME_ZONE = 'America/Toronto';
const DAY_MS = 24 * 60 * 60 * 1000;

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

// Toronto's clock reading for an instant, as UTC milliseconds of that wall-clock time.
const TORONTO_CLOCK = new Intl.DateTimeFormat('en-US', {
  timeZone: TIME_ZONE, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric',
  hour: 'numeric', minute: 'numeric', second: 'numeric',
});

function torontoOffsetMs(instant) {
  const p = Object.fromEntries(TORONTO_CLOCK.formatToParts(new Date(instant)).map((x) => [x.type, Number(x.value)]));
  const wall = Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second);
  return wall - Math.floor(instant / 1000) * 1000;
}

/** The instant (UTC ms) at which a Toronto day key starts (00:00 Toronto). */
function torontoMidnightMs(day) {
  const wall = toUtcMs(day);
  let t = wall;
  for (let i = 0; i < 2; i++) t = wall - torontoOffsetMs(t); // the offset changes on clock-change days
  return t;
}

/**
 * Milliseconds from `now` until the next Toronto midnight (SPEC.md 17.1, for the
 * "Done for today" countdown). Clock-change days are 23 or 25 hours long.
 */
export function msUntilTorontoMidnight(now = new Date()) {
  const tomorrow = addDays(torontoDay(now), 1);
  return torontoMidnightMs(tomorrow) - now.getTime();
}
