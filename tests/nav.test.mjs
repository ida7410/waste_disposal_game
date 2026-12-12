// Back = up one level (SPEC.md 16.4b): each screen's parent is fixed, never the history.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { backOf, homeScreen, levelsScreen, tutorialScreen, playScreen, summaryScreen, homeChildScreen, bookScreen } from '../js/nav.js';

const nop = () => {};

test('Home has no back; a level list goes back to Home', () => {
  const home = homeScreen(nop);
  assert.equal(backOf(home), null);
  assert.equal(backOf(levelsScreen(nop, home)), home);
});

test('level list -> How to Play -> Skip -> level list -> back = Home (the tutorial is never returned to)', () => {
  const home = homeScreen(nop);
  const levels = levelsScreen(nop, home);
  const intro = tutorialScreen(nop, levels);
  assert.equal(backOf(intro), levels, 'How to Play goes back to the level list it was opened from');
  // Skip: the level list is drawn again, and it is a new screen whose parent is Home.
  const levelsAgain = levelsScreen(nop, home);
  assert.equal(backOf(levelsAgain), home);
  assert.notEqual(backOf(levelsAgain), intro);
});

test('a tutorial opened from Home returns to Home, and so does its example', () => {
  const home = homeScreen(nop);
  const intro = tutorialScreen(nop, home);
  const example = tutorialScreen(nop, backOf(intro));
  assert.equal(backOf(example), home);
});

test("a level being played and its summary go back to that step's level list", () => {
  const home = homeScreen(nop);
  const levels = levelsScreen(nop, home);
  const play = playScreen(nop, levels);
  const summary = summaryScreen(nop, levels);
  assert.equal(backOf(play), levels);
  assert.equal(backOf(summary), levels);
});

test('Today\'s Sort, its summary, Profile and Leaderboards go back to Home', () => {
  const home = homeScreen(nop);
  assert.equal(backOf(homeChildScreen('daily', nop, home)), home);
  assert.equal(backOf(homeChildScreen('summary', nop, home)), home);
  assert.equal(backOf(homeChildScreen('profile', nop, home)), home);
  assert.equal(backOf(homeChildScreen('leaderboard', nop, home)), home);
});

test('the Sorting Book from Home goes back to Home; from a summary it goes back to that summary', () => {
  const home = homeScreen(nop);
  assert.equal(backOf(bookScreen(nop, home)), home);
  const levels = levelsScreen(nop, home);
  const summary = summaryScreen(nop, levels);
  const book = bookScreen(nop, summary);
  assert.equal(backOf(book), summary);
  assert.equal(backOf(backOf(book)), levels, 'and that summary goes back to its level list');
});
