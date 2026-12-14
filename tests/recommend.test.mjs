// Cleared levels, stars and the recommended level (SPEC.md 17.5, 17.6). No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { isCleared, starsFor, recommendedLevel, CLEARED_ACCURACY } from '../js/recommend.js';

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

test('the recommended level is the first one without 2 stars in the step (round 13)', () => {
  assert.equal(recommendedLevel(LEVELS, bests({})), 1, 'nothing played: the first');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.7 })), 1, 'cleared with 1 star: it stays recommended');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.84 })), 1);
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.85 })), 2, '2 stars: the next level');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.9, 3: 0.95 })), 2, 'a later 2 stars does not skip the gap');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.7, 2: 0.7, 3: 0.7, 4: 0.7 })), 1, 'all cleared at 1 star: still the first');
  assert.equal(recommendedLevel(LEVELS, bests({ 1: 0.85, 2: 0.9, 3: 1, 4: 0.85 })), null, 'all at 2 stars or more');
});

test('the step card line counts the cleared levels, or the stars once all are cleared', async () => {
  const { nextText, clearedText, allClearedText } = await import('../js/text.js');
  assert.equal(nextText('Chapter 3, Paper'), 'Next: Chapter 3, Paper');
  assert.equal(clearedText(2, 4), '2 of 4 cleared');
  assert.equal(allClearedText(9), 'All cleared · 9 stars');
  assert.equal(allClearedText(1), 'All cleared · 1 star');
});
