// Learn the Rules chapters (SPEC.md 7.2): membership, the stop at a later chapter,
// the level lists of each step, and the validator rules for chapters[] (SPEC.md 8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFlow, startWalk, answerWalk, currentPrompt } from '../js/flow.js';
import { buildRoutes, validateData } from '../js/validate-core.js';
import { nodeChapters, itemChapter, chapterItems } from '../js/chapters.js';
import { levelsFor, levelItemsFor, chapterOfItem } from '../js/levels.js';
import { scoreQuestions, POINTS } from '../js/scoring.js';
import { askHeading } from '../js/text.js';

const real = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const clone = () => structuredClone(real);
const byId = (id) => real.items.find((it) => it.id === id);
const flow = createFlow(real);
const routes = buildRoutes(real);
const nodeChapter = nodeChapters(real.chapters);

test('each chapter introduces its questions; every question is introduced once', () => {
  const questions = real.flowNodes.filter((n) => n.type !== 'leaf').map((n) => n.id).sort();
  const introduced = real.chapters.flatMap((c) => c.introduces).sort();
  assert.deepEqual(introduced, questions);
  assert.deepEqual(real.chapters.map((c) => c.chapter), [1, 2, 3, 4]);
});

test('an item\'s chapter is the highest chapter on its route; own items per chapter match SPEC 7.2', () => {
  const own = [1, 2, 3, 4].map((c) => real.items.filter((it) => itemChapter(it, routes, nodeChapter) === c).length);
  assert.deepEqual(own, [10, 15, 10, 10]);
  assert.equal(itemChapter(byId('water-bottle'), routes, nodeChapter), 4);
  assert.equal(itemChapter(byId('paint'), routes, nodeChapter), 1);
});

test('a chapter plays its own items plus alsoPlays, each once', () => {
  for (const c of real.chapters) {
    const items = chapterItems(real, c.chapter, routes);
    const ids = items.map((it) => it.id);
    assert.equal(new Set(ids).size, ids.length, `chapter ${c.chapter} repeats an item`);
    for (const id of c.alsoPlays) assert.ok(ids.includes(id), `${id} missing from chapter ${c.chapter}`);
  }
  const ch1 = chapterItems(real, 1, routes).length;
  assert.equal(ch1, 10 + real.chapters[0].alsoPlays.length);
});

test('a water bottle in chapter 1 stops at the first later question, as correct', () => {
  let w = startWalk(flow, byId('water-bottle'), 1);
  assert.equal(currentPrompt(flow, w).node.id, 'q-hazard');
  w = answerWalk(flow, w, 'no');
  w = answerWalk(flow, w, 'no'); // not alcohol: the next question is in chapter 2
  assert.equal(w.done, true);
  assert.equal(w.outcome, 'later-chapter');
  assert.equal(w.laterChapter, 2);
  const s = scoreQuestions(w);
  assert.equal(s.correct, true);
  assert.equal(s.points, POINTS.correct);
});

test('a wrong answer before the stopping point is still a miss', () => {
  let w = startWalk(flow, byId('water-bottle'), 1);
  w = answerWalk(flow, w, 'yes'); // "hazardous?" yes: wrong for a water bottle
  assert.equal(w.done, true);
  assert.equal(w.outcome, 'missed');
});

test('an item played in its own chapter is walked to its bin, not stopped', () => {
  let w = startWalk(flow, byId('paint'), 1);
  w = answerWalk(flow, w, 'yes');
  assert.equal(w.outcome, 'correct');
  assert.equal(w.leaf.id, 'leaf-special');
});

test('without a chapter (no stop) the walk keeps asking, as before', () => {
  let w = startWalk(flow, byId('water-bottle'));
  w = answerWalk(flow, w, 'no');
  w = answerWalk(flow, w, 'no');
  assert.equal(w.done, false);
  assert.equal(currentPrompt(flow, w).node.id, 'q-food');
});

test('levelsFor: Which Bin? and Bin Day use levels; Learn the Rules uses chapters', () => {
  const quick = levelsFor(real, 'quick-sort');
  assert.deepEqual(quick.map((l) => l.name), real.levels.map((l) => l.name));
  assert.equal(quick.reduce((n, l) => n + l.items.length, 0), real.items.length);
  // Bin Day has its own levels, by the steps (0.5.0): every item with steps is in one, items without may be.
  const prep = levelsFor(real, 'prep-sort');
  assert.deepEqual(prep.map((l) => l.name), real.binDayLevels.map((l) => l.name));
  const inPrep = new Set(prep.flatMap((l) => l.items.map((it) => it.id)));
  assert.equal(inPrep.size, prep.reduce((n, l) => n + l.items.length, 0), 'no item twice');
  for (const it of real.items) if (it.steps.length) assert.ok(inPrep.has(it.id), `${it.id} has steps, so it is in Bin Day`);

  const chapters = levelsFor(real, 'ask-questions');
  assert.deepEqual(chapters.map((c) => c.name), real.chapters.map((c) => c.name));
  assert.equal(levelItemsFor(real, 'ask-questions', 1).length, chapterItems(real, 1, routes).length);
  assert.equal(levelItemsFor(real, 'ask-questions', 99).length, 0);
  assert.equal(chapterOfItem(real, byId('tissue')), 3);
});

// ---- Validator rules for chapters[] (SPEC.md 8) ----

const hasError = (r, text) => r.errors.some((e) => e.includes(text));

test('chapters must be numbered in order', () => {
  const d = clone();
  d.chapters[1].chapter = 5;
  assert.ok(hasError(validateData(d), 'must be numbered 2'));
});

test('a chapter may only introduce question nodes', () => {
  const d = clone();
  d.chapters[0].introduces.push('leaf-special');
  assert.ok(hasError(validateData(d), 'not a question node'));
});

test('every question is introduced by exactly one chapter', () => {
  const twice = clone();
  twice.chapters[2].introduces.push('q-hazard');
  assert.ok(hasError(validateData(twice), 'introduced by chapters'));
  const none = clone();
  none.chapters[3].introduces = [];
  assert.ok(hasError(validateData(none), 'is not introduced by any chapter'));
});

test('a question is never in an earlier chapter than the question before it', () => {
  const d = clone();
  // q-paper-dirty comes after the paper question in chapter 3; moving it to chapter 1 breaks the order.
  d.chapters[2].introduces = d.chapters[2].introduces.filter((id) => id !== 'q-paper-dirty');
  d.chapters[0].introduces.push('q-paper-dirty');
  assert.ok(hasError(validateData(d), 'comes earlier'));
});

test('alsoPlays: real items, from a later chapter, each named once', () => {
  const unknown = clone();
  unknown.chapters[0].alsoPlays.push('no-such-item');
  assert.ok(hasError(validateData(unknown), 'which is not an item'));

  const notLater = clone();
  notLater.chapters[3].alsoPlays.push('pop-can'); // pop-can is chapter 4 itself
  assert.ok(hasError(validateData(notLater), 'needs a later chapter'));

  const twice = clone();
  twice.chapters[1].alsoPlays.push('water-bottle');
  assert.ok(hasError(validateData(twice), 'alsoPlays of chapters'));
});

test('a data file without chapters is fatal', () => {
  const d = clone();
  delete d.chapters;
  const r = validateData(d);
  assert.equal(r.fatal, true);
  assert.ok(hasError(r, 'Top-level "chapters" must be an array'));
});

test('the stop message names the next chapter once, without doubled punctuation', () => {
  const text = askHeading('later-chapter', 'Blue Bin', { chapter: 2, name: 'What Is It Made Of?' });
  assert.equal(text, 'Right so far. The next question is in Chapter 2 (What Is It Made Of?). It goes to: Blue Bin.');
});
