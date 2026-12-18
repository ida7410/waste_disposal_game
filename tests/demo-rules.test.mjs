import { test } from 'node:test';
import assert from 'node:assert/strict';
import { afterSession, sessionNotNow, sessionPlay, hideDailyCard, dailyCardHidden, resetDemoRules, DEMO_KEYS } from '../demo/rules.js';

const memory = () => {
  const m = new Map();
  return { m, getItem: (k) => (m.has(k) ? m.get(k) : null), setItem: (k, v) => m.set(k, String(v)), removeItem: (k) => m.delete(k) };
};
// Noon in Toronto, so a day step never crosses midnight there.
const day = (d) => new Date(`2026-12-${String(d).padStart(2, '0')}T17:00:00Z`);

test('after you park: never on the first session, then at most once a day', () => {
  const s = memory();
  assert.deepEqual(afterSession(s, 'park', day(10)), { show: false, why: 'first' });
  assert.deepEqual(afterSession(s, 'park', day(10)), { show: true });
  assert.deepEqual(afterSession(s, 'park', day(10)), { show: false, why: 'today' });
  assert.deepEqual(afterSession(s, 'park', day(11)), { show: true });
});

test('after you park: two Not Now in a row pause it for 7 days; Play breaks the run', () => {
  const s = memory();
  afterSession(s, 'park', day(1));
  assert.equal(sessionNotNow(s, 'park', day(2)), false);
  sessionPlay(s, 'park');
  assert.equal(sessionNotNow(s, 'park', day(3)), false);
  assert.equal(sessionNotNow(s, 'park', day(4)), true);
  assert.deepEqual(afterSession(s, 'park', day(5)), { show: false, why: 'paused' });
  assert.deepEqual(afterSession(s, 'park', day(10)), { show: false, why: 'paused' });
  assert.deepEqual(afterSession(s, 'park', day(11)), { show: true });
});

test('after a ride counts apart from after you park', () => {
  const s = memory();
  afterSession(s, 'park', day(10));
  assert.deepEqual(afterSession(s, 'park', day(10)), { show: true });
  assert.deepEqual(afterSession(s, 'ride', day(10)), { show: false, why: 'first' });
  assert.deepEqual(afterSession(s, 'ride', day(10)), { show: true });
});

test('item of the day: ✕ hides it until the next Toronto day', () => {
  const s = memory();
  assert.equal(dailyCardHidden(s, day(10)), false);
  hideDailyCard(s, day(10));
  assert.equal(dailyCardHidden(s, day(10)), true);
  assert.equal(dailyCardHidden(s, day(11)), false);
});

test('reset clears only the demo keys, never the game keys', () => {
  const s = memory();
  s.setItem('sortright.run.v1', '{}');
  afterSession(s, 'park', day(10));
  afterSession(s, 'ride', day(10));
  hideDailyCard(s, day(10));
  resetDemoRules(s);
  assert.deepEqual([...s.m.keys()], ['sortright.run.v1']);
  assert.ok(DEMO_KEYS.every((k) => k.startsWith('sortifyDemo.')));
});
