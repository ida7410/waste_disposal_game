// Cleared levels, stars, the recommended level and tips (SPEC.md 17.5, 17.6). No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCleared, starsFor, recommendedLevel, tipFor, CLEARED_ACCURACY } from '../js/recommend.js';

const LEVELS = [{ level: 1, name: 'Basics' }, { level: 2, name: 'Everyday mix-ups' }, { level: 3, name: 'Toronto surprises' }, { level: 4, name: 'Details matter' }];
const bests = (map) => (lv) => map[lv] ?? null;

test('cleared at 70%, the same mark as before', () => {
  assert.equal(CLEARED_ACCURACY, 0.7);
  assert.equal(isCleared(0.7), true);
  assert.equal(isCleared(0.69), false);
  assert.equal(isCleared(null), false);
});

test('stars: 70% = 1, 85% = 2, 100% = 3; nothing below 70%', () => {
  assert.deepEqual([0.0, 0.69, 0.7, 0.84, 0.85, 0.99, 1].map(starsFor), [0, 0, 1, 1, 2, 2, 3]);
  assert.equal(starsFor(null), 0);
});

test('the recommended level is the first one not cleared in the step', () => {
  assert.equal(recommendedLevel(LEVELS, bests({})), 1, 'nothing played: the first');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.9 })), 2);
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.9, 3: 0.95 })), 2, 'a later clear does not skip the gap');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.7 })), null, 'all cleared');
});

test('tips name the recommended level, and show only on the row right after it', () => {
  const none = bests({});
  assert.equal(tipFor(LEVELS, 1, none), null, 'the recommended level itself has no tip');
  assert.equal(tipFor(LEVELS, 2, none), 'Basics', 'the row right after the recommended one');
  assert.equal(tipFor(LEVELS, 3, none), null, 'no tip on the rows after that');
  assert.equal(tipFor(LEVELS, 4, none), null);
  // Basics cleared: Everyday mix-ups is recommended; only the row right after it gets a tip.
  const basicsDone = bests({ 1: 0.9 });
  assert.equal(tipFor(LEVELS, 1, basicsDone), null, 'a cleared level before the recommendation: no tip');
  assert.equal(tipFor(LEVELS, 2, basicsDone), null);
  assert.equal(tipFor(LEVELS, 3, basicsDone), 'Everyday mix-ups');
  assert.equal(tipFor(LEVELS, 4, basicsDone), null);
});

test('no tip once the whole step is cleared', () => {
  const all = bests({ 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.7 });
  assert.equal(tipFor(LEVELS, 4, all), null);
});

test('the step card line counts the cleared levels, or the stars once all are cleared', async () => {
  const { nextText, clearedText, allClearedText } = await import('../js/text.js');
  assert.equal(nextText('Chapter 3, Paper'), 'Next: Chapter 3, Paper');
  assert.equal(clearedText(2, 4), '2 of 4 cleared');
  assert.equal(allClearedText(9), 'All cleared · 9 stars');
  assert.equal(allClearedText(1), 'All cleared · 1 star');
});
