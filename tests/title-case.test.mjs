// Title Case rule (.ux-profile.md voice section, SPEC 16.4b): every word is capitalised, except a, an, the, and, or,
// for, of, to, in, at, by when they are in the middle. The first and last word are always capitalised, and both halves
// of a hyphenated word are capitalised. Checks buttons, chips, titles, item names and bin labels.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const SMALL = new Set(['a', 'an', 'the', 'and', 'or', 'for', 'of', 'to', 'in', 'at', 'by']);

/** The rule as a function: used by the test below (the strings it checks are the app's). */
export function titleCase(text) {
  const words = text.split(' ');
  return words.map((word, i) => {
    const lead = word.match(/^[(“"]*/)[0];
    const core = word.slice(lead.length);
    const first = i === 0;
    const last = i === words.length - 1;
    if (!first && !last && SMALL.has(core.toLowerCase())) return lead + core.toLowerCase();
    return lead + core.split('-').map((part) => (part ? part.charAt(0).toUpperCase() + part.slice(1) : part)).join('-');
  }).join(' ');
}

// Button, chip and title strings the app shows (as written in the source).
const UI_STRINGS = [
  'Pour Out', 'Put Lid On', 'Lid On', 'Lid Off', 'Tape Ends', 'Read Label',
  'Start Here', 'Good to Know', 'Skip Tutorial', 'Skip', 'Replay', 'Replay Tutorial', 'Replay Today’s Items', 'Play Again',
  'Practice Missed Items', 'Practice Done', 'Not Cleared Yet', 'Done for Today', 'Today’s Sort', 'How to Play',
  'Sorting Book', 'Back to Home', 'Back to Levels', 'Try Again', 'Your Profile', 'Redeem Points: Coming Soon',
  'Recommended', 'Leaderboards', 'Blue Bin', 'Green Bin', 'Garbage', 'Special Drop-Off', 'Return for Deposit',
  'Next', 'Good to Know', 'Put Lid On', 'Sorting Book', 'Practice', 'Finish the Course', 'Home', 'Return to Home', 'Start Over',
  'What Goes Where', 'How You Get There', 'Sort My Item', 'Back One Step', 'It Goes In', 'No, I Can’t Empty It',
];

const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));

test('the rule itself: middle small words stay lower, the ends and hyphen halves are capitalised', () => {
  assert.equal(titleCase('return for deposit'), 'Return for Deposit');
  assert.equal(titleCase('special drop-off'), 'Special Drop-Off');
  assert.equal(titleCase('put lid on'), 'Put Lid On');
  assert.equal(titleCase('paper towel used with cleaning spray'), 'Paper Towel Used With Cleaning Spray');
  assert.equal(titleCase('cup with a label'), 'Cup With a Label');
  assert.equal(titleCase('light bulb (any kind)'), 'Light Bulb (Any Kind)');
  assert.equal(titleCase('lithium-ion battery (phone or laptop)'), 'Lithium-Ion Battery (Phone or Laptop)');
});

test('every button, chip and title string follows the rule', () => {
  for (const s of UI_STRINGS) assert.equal(titleCase(s), s, `"${s}" should read "${titleCase(s)}"`);
});

test('every item name and bin label follows the rule', () => {
  for (const item of items.items) assert.equal(titleCase(item.name), item.name, `item "${item.id}"`);
  for (const bin of items.bins) assert.equal(titleCase(bin.label), bin.label, `bin "${bin.id}"`);
});
