// js/streak.js: SPEC.md 14.3 rules, Toronto day keys, the "alive" rule (used by the server).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  torontoDay, addDays, daysBetween, emptyStreak, recordPlayDay, isAlive, streakForDisplay,
} from '../js/streak.js';
import { streakLine } from '../js/text.js';

const at = (iso) => new Date(iso);
test('first play starts a streak of 1', () => {
  assert.deepEqual(recordPlayDay(emptyStreak(), '2026-12-03'), { current: 1, best: 1, lastDay: '2026-12-03' });
  assert.deepEqual(recordPlayDay(undefined, '2026-12-03'), { current: 1, best: 1, lastDay: '2026-12-03' });
});

test('same day: no change', () => {
  const s = { current: 4, best: 6, lastDay: '2026-12-03' };
  assert.equal(recordPlayDay(s, '2026-12-03'), s);
});

test('next day: current + 1, best follows', () => {
  const s = recordPlayDay({ current: 6, best: 6, lastDay: '2026-12-02' }, '2026-12-03');
  assert.deepEqual(s, { current: 7, best: 7, lastDay: '2026-12-03' });
});

test('a gap resets to 1 but keeps best', () => {
  const s = recordPlayDay({ current: 5, best: 9, lastDay: '2026-11-30' }, '2026-12-03');
  assert.deepEqual(s, { current: 1, best: 9, lastDay: '2026-12-03' });
});

test('a day before lastDay (clock set back) changes nothing', () => {
  const s = { current: 3, best: 3, lastDay: '2026-12-03' };
  assert.equal(recordPlayDay(s, '2026-12-01'), s);
});

test('a week of daily play', () => {
  let s = emptyStreak();
  for (let i = 0; i < 7; i++) s = recordPlayDay(s, addDays('2026-12-01', i));
  assert.deepEqual(s, { current: 7, best: 7, lastDay: '2026-12-07' });
});

test('day keys use Toronto time: the midnight boundary in winter (UTC-5)', () => {
  assert.equal(torontoDay(at('2026-12-03T04:59:59Z')), '2026-12-02');
  assert.equal(torontoDay(at('2026-12-03T05:00:00Z')), '2026-12-03');
});

test('day keys use Toronto time: the midnight boundary in summer (UTC-4)', () => {
  assert.equal(torontoDay(at('2026-07-15T03:59:59Z')), '2026-07-14');
  assert.equal(torontoDay(at('2026-07-15T04:00:00Z')), '2026-07-15');
});

test('playing just before and just after Toronto midnight counts as two days', () => {
  let s = recordPlayDay(emptyStreak(), torontoDay(at('2026-12-03T04:58:00Z'))); // 11:58 pm Dec 2
  s = recordPlayDay(s, torontoDay(at('2026-12-03T05:02:00Z'))); // 12:02 am Dec 3
  assert.equal(s.current, 2);
  // ...but not a UTC-midnight boundary, which is 7 pm in Toronto.
  let t = recordPlayDay(emptyStreak(), torontoDay(at('2026-12-02T23:58:00Z')));
  t = recordPlayDay(t, torontoDay(at('2026-12-03T00:02:00Z')));
  assert.equal(t.current, 1);
});

test('DST change days are still one day apart', () => {
  // Spring forward: 2026-03-08. Fall back: 2026-11-01.
  assert.equal(torontoDay(at('2026-03-08T04:59:00Z')), '2026-03-07');
  assert.equal(torontoDay(at('2026-03-08T05:00:00Z')), '2026-03-08');
  assert.equal(daysBetween('2026-03-07', '2026-03-08'), 1);
  assert.equal(daysBetween('2026-03-08', '2026-03-09'), 1);
  assert.equal(daysBetween('2026-10-31', '2026-11-01'), 1);
  assert.equal(daysBetween('2026-11-01', '2026-11-02'), 1);
  assert.equal(addDays('2026-11-01', 1), '2026-11-02');
});

test('month, year and leap-day rollovers', () => {
  assert.equal(addDays('2026-11-30', 1), '2026-12-01');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(addDays('2028-02-28', 1), '2028-02-29');
  assert.equal(addDays('2026-03-01', -1), '2026-02-28');
  const s = recordPlayDay({ current: 2, best: 2, lastDay: '2026-12-31' }, '2027-01-01');
  assert.equal(s.current, 3);
});

test('alive rule: today or yesterday; otherwise shown as 0 straight away', () => {
  const s = { current: 5, best: 8, lastDay: '2026-12-02' };
  assert.equal(isAlive(s, '2026-12-02'), true);
  assert.equal(isAlive(s, '2026-12-03'), true);
  assert.equal(isAlive(s, '2026-12-04'), false);
  assert.deepEqual(streakForDisplay(s, '2026-12-03'), { current: 5, best: 8, played: true });
  assert.deepEqual(streakForDisplay(s, '2026-12-04'), { current: 0, best: 8, played: true });
  assert.deepEqual(streakForDisplay(emptyStreak(), '2026-12-04'), { current: 0, best: 0, played: false });
  assert.equal(isAlive(emptyStreak(), '2026-12-04'), false);
});

test('Home streak line, from the streak the server sends', () => {
  assert.equal(streakLine({ current: 0, best: 0, lastDay: null }), 'Finish a level today to start a daily streak.');
  assert.equal(streakLine({ current: 2, best: 4, lastDay: '2026-12-03' }), 'Daily streak: 2 days (best 4 days)');
  assert.equal(streakLine({ current: 1, best: 1, played: true }), 'Daily streak: 1 day (best 1 day)');
  assert.equal(streakLine({ current: 3, best: 5, played: true }), 'Daily streak: 3 days (best 5 days)');
  assert.equal(streakLine({ current: 0, best: 5, played: true }),
    'Daily streak: 0 days (best 5 days). Finish a level today to start again.');
});

