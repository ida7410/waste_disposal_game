// The feedback card's children (U3 polish): empty parts are dropped, so no card prints "null".
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cardParts } from '../js/modes/feedback-parts.js';

test('empty parts (null, undefined, false) are dropped; real parts stay in order', () => {
  const a = { name: 'head' };
  const b = { name: 'reason' };
  const next = { name: 'next' };
  assert.deepEqual(cardParts([a, null, b, undefined, false, next]), [a, b, next]);
  assert.deepEqual(cardParts([a, b, next]), [a, b, next]);
});

test('a card without a tip has no null child (Which Bin? has no tip)', () => {
  const tip = null;
  const parts = cardParts(['head', ...[], 'reason', ...[], tip ? 'tip' : null, 'next']);
  assert.equal(parts.includes(null), false);
  assert.deepEqual(parts, ['head', 'reason', 'next']);
});

test('no card string is "null" or "undefined" after filtering', () => {
  const text = cardParts([null, 'Right!', undefined, 'Reason', false]).map(String).join(' ');
  assert.equal(/\b(null|undefined)\b/.test(text), false);
});
