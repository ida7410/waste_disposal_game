// Learn the Rules levels (SPEC.md 7.2): the same levels as Which Bin?, grouped by the answers an item takes;
// a run plays one item from each group. Also the level lists of each step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFlow, startWalk, answerWalk, currentPrompt } from '../js/flow.js';
import { levelsFor, levelItemsFor, learnGroups, learnRunItems } from '../js/levels.js';

const real = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const byId = (id) => real.items.find((it) => it.id === id);
const flow = createFlow(real);

test('levelsFor: Which Bin? and Learn the Rules share the levels; Bin Day has its own', () => {
  const quick = levelsFor(real, 'quick-sort');
  assert.deepEqual(quick.map((l) => l.name), real.levels.map((l) => l.name));
  assert.equal(quick.reduce((n, l) => n + l.items.length, 0), real.items.length);
  assert.deepEqual(levelsFor(real, 'ask-questions'), quick);
  // Bin Day has its own levels, by the steps (0.5.0): every item with steps is in one, items without may be.
  const prep = levelsFor(real, 'prep-sort');
  assert.deepEqual(prep.map((l) => l.name), real.binDayLevels.map((l) => l.name));
  const inPrep = new Set(prep.flatMap((l) => l.items.map((it) => it.id)));
  assert.equal(inPrep.size, prep.reduce((n, l) => n + l.items.length, 0), 'no item twice');
  for (const it of real.items) if (it.steps.length) assert.ok(inPrep.has(it.id), `${it.id} has steps, so it is in Bin Day`);
  assert.equal(levelItemsFor(real, 'ask-questions', 99).length, 0);
});

test('groups: items with the same answers (exitNode), in data order; runs of 5, 5, 6 and 6 items', () => {
  const sizes = [1, 2, 3, 4].map((l) => learnGroups(levelItemsFor(real, 'ask-questions', l)).length);
  assert.deepEqual(sizes, [5, 5, 6, 6]);
  for (const l of [1, 2, 3, 4]) {
    for (const g of learnGroups(levelItemsFor(real, 'ask-questions', l))) {
      assert.equal(new Set(g.map((it) => it.exitNode)).size, 1, 'one exitNode per group');
    }
  }
  const drop = learnGroups(levelItemsFor(real, 'ask-questions', 1)).find((g) => g[0].exitNode === 'leaf-special');
  assert.deepEqual(drop.map((it) => it.id), ['paint', 'propane', 'lithium-battery', 'needle', 'spray-paint']);
});

test('a run plays one item from each group, and every item can be picked', () => {
  const items = levelItemsFor(real, 'ask-questions', 1);
  const groups = learnGroups(items);
  const seen = new Set();
  let n = 0;
  const rng = () => ((n = (n * 9301 + 49297) % 233280) / 233280);
  for (let i = 0; i < 200; i++) {
    const run = learnRunItems(items, rng);
    assert.equal(run.length, groups.length);
    assert.equal(new Set(run.map((it) => it.exitNode)).size, groups.length, 'one per group');
    run.forEach((it) => seen.add(it.id));
  }
  assert.equal(seen.size, items.length, 'every item of the level shows up over many runs');
});

test('every walk goes all the way to the bin (no chapter stops)', () => {
  let w = startWalk(flow, byId('water-bottle'));
  w = answerWalk(flow, w, 'no');
  w = answerWalk(flow, w, 'no');
  assert.equal(w.done, false);
  assert.equal(currentPrompt(flow, w).node.id, 'q-food');
});
