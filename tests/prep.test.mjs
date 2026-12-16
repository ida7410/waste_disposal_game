// state.js, scorePrep and the Prep & Sort copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import {
  createItemState, applyAction, canApply, pendingSteps, contaminants, needsEmptying, blockedReason,
} from '../js/state.js';
import { scorePrep, POINTS, missedStepCount } from '../js/scoring.js';
import { stateChips, prepHeading, nextTimeSentence, toolLabel, actionDoneText, nothingToDoText, nextStepText } from '../js/text.js';
import { validateData } from '../js/validate-core.js';
import { createFlow, nodeById } from '../js/flow.js';

const real = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const byId = (id) => real.items.find((it) => it.id === id);
const doAll = (item) => item.steps.reduce((s, a) => applyAction(s, a).state, createItemState(item));

test('state starts from item.start and is never mutated', () => {
  const bottle = byId('pop-can');
  const s0 = createItemState(bottle);
  assert.deepEqual(s0, { liquid: true });
  const { state: s1, changed } = applyAction(s0, 'pour');
  assert.equal(changed, true);
  assert.equal(s1.liquid, false);
  assert.equal(s0.liquid, true, 'original untouched');
  assert.equal(bottle.start.liquid, true, 'data untouched');
});

test('actions that do not apply change nothing', () => {
  const box = createItemState(byId('cereal-box'));
  for (const a of ['pour', 'scrape', 'rinse', 'lid', 'remove-lid', 'tape']) {
    assert.equal(canApply(box, a), false, a);
    assert.equal(applyAction(box, a).state, box);
  }
  const once = applyAction(box, 'flip').state;
  assert.equal(applyAction(once, 'flip').changed, false, 'label can only be read once');
});

test('pending steps follow the data, in order, until done', () => {
  // Round 20: the carton starts capped. Only the last lid step counts, so the cap already being on hides it at first.
  const bottle = byId('milk-carton');
  let s = createItemState(bottle);
  assert.deepEqual(pendingSteps(bottle, s), ['pour']);
  s = applyAction(s, 'remove-lid').state;
  assert.deepEqual(pendingSteps(bottle, s), ['pour', 'lid']);
  s = applyAction(s, 'pour').state;
  assert.deepEqual(pendingSteps(bottle, s), ['lid']);
  s = applyAction(s, 'lid').state;
  assert.deepEqual(pendingSteps(bottle, s), []);
});

test('a carton cap can go back on full (round 21) or after emptying; a glass jar lid is removed before scraping', () => {
    // Milk carton (starts capped, round 20): cap off, empty it, cap back on. The cap may go on a full carton too:
    // a message saying to empty it first gave the answer away (round 21), and sorting it full is still a miss.
    const capped = createItemState(byId('milk-carton'));
    assert.equal(blockedReason(capped, 'pour'), 'remove-lid-first');
    const bottle = applyAction(capped, 'remove-lid').state;

    assert.equal(blockedReason(bottle, 'lid'), null);
    assert.equal(applyAction(bottle, 'lid').state.lid, true);

    const poured = applyAction(bottle, 'pour').state;

    assert.equal(blockedReason(poured, 'lid'), null);

    const closedBottle = applyAction(poured, 'lid').state;

    assert.equal(closedBottle.lid, true);

    // Glass jar: remove the attached lid before scraping.
    const jarItem = byId('sauce-jar');
    const jar = createItemState(jarItem);

    assert.equal(jar.lid, true);
    assert.equal(blockedReason(jar, 'scrape'), 'remove-lid-first');

    // Scraping while the lid is attached must not work.
    assert.equal(applyAction(jar, 'scrape').changed, false);

    // Remove the lid.
    const openedJar = applyAction(jar, 'remove-lid').state;

    assert.equal(openedJar.lid, false);
    assert.equal(blockedReason(openedJar, 'scrape'), null);

    // Scrape the sauce out.
    const scrapedJar = applyAction(openedJar, 'scrape').state;

    assert.equal(scrapedJar.food, false);
    assert.deepEqual(pendingSteps(jarItem, scrapedJar), []);
});

test('every item in the data can be made ready using its own steps', () => {
  for (const item of real.items) assert.deepEqual(pendingSteps(item, doAll(item)), [], item.id);
});

test('contaminants and the "can\'t empty" option', () => {
  assert.deepEqual(contaminants(createItemState(byId('water-bottle'))), ['liquid']);
  assert.deepEqual(contaminants(createItemState(byId('sauce-jar'))), ['food']);
  assert.equal(needsEmptying(createItemState(byId('pop-can'))), true);
  assert.equal(needsEmptying(createItemState(byId('aa-batteries'))), false);
});

test('scorePrep: right bin and ready is correct', () => {
  const bottle = byId('water-bottle');
  const r = scorePrep(bottle, doAll(bottle), bottle.bin);
  assert.equal(r.outcome, 'correct');
  assert.equal(r.correct, true);
  assert.equal(r.points, POINTS.correct);
  assert.equal(r.reason, bottle.reason);
});

test('scorePrep: full container in its (recycling) bin splashes and loses 5 for the missed Empty (round 25)', () => {
  const bottle = byId('water-bottle');
  const r = scorePrep(bottle, createItemState(bottle), bottle.bin);
  assert.equal(r.outcome, 'contaminated');
  assert.equal(r.splash, true);
  assert.equal(r.points, 5);
  assert.deepEqual(r.contaminants, ['liquid']);
});

test('scorePrep: emptied but lid off loses 5 for the missed step (round 25)', () => {
  const bottle = byId('milk-carton');
  const s = ['remove-lid', 'pour'].reduce((st, a) => applyAction(st, a).state, createItemState(bottle));
  const r = scorePrep(bottle, s, bottle.bin);
  assert.equal(r.outcome, 'partial');
  assert.equal(r.points, 5);
  assert.deepEqual(r.pending, ['lid']);
  assert.equal(r.correct, false);
});

test('scorePrep: untaped batteries in the right bin lose 5 (round 25)', () => {
  const aa = byId('aa-batteries');
  const r = scorePrep(aa, createItemState(aa), aa.bin);
  assert.equal(r.points, POINTS.correct - POINTS.missedStep);
  assert.equal(r.splash, false);
  assert.deepEqual(r.pending, ['tape']);
});

test('scorePrep: wrong bin, and giving up', () => {
  const can = byId('pop-can');
  const wrong = scorePrep(can, doAll(can), 'green');
  assert.equal(wrong.outcome, 'wrong');
  assert.equal(wrong.points, 0);
  assert.equal(wrong.splash, false);
  assert.equal(scorePrep(can, doAll(can), 'green', { noops: 3 }).points, 0, 'a wrong bin ignores the taps');

  // Bin Day has no "Can't empty it now" (round 19): a full can in the Garbage is just the wrong bin.
  const full = scorePrep(can, createItemState(can), 'garbage');
  assert.equal(full.outcome, 'wrong');
  assert.equal(full.points, 0);
});

test('scorePrep (round 25): 10 at most, -1 a wrong tap, -5 a missed step, never below 0, no bonus', () => {
  const box = byId('cereal-box');
  assert.equal(scorePrep(box, createItemState(box), box.bin).points, 10);
  assert.equal(scorePrep(box, createItemState(box), box.bin, { noops: 2 }).points, 8);
  assert.equal(scorePrep(box, createItemState(box), box.bin, { noops: 2 }).correct, true);
  assert.equal(scorePrep(box, createItemState(box), box.bin, { noops: 30 }).points, 0);
  const aa = byId('aa-batteries');
  assert.equal(scorePrep(aa, createItemState(aa), aa.bin, { noops: 3 }).points, 2);
  assert.equal(scorePrep(aa, createItemState(aa), aa.bin, { noops: 9 }).points, 0);
  // Pour and scrape are one Empty button, so both left count as one missed step.
  assert.equal(missedStepCount(['pour', 'scrape'], ['liquid', 'food']), 1);
  assert.equal(missedStepCount(['pour', 'lid'], ['liquid']), 2);
  assert.equal(missedStepCount([], []), 0);
});

test('Prep & Sort reads "can\'t empty" and scraps from the prep node', () => {
  // (The tree rules for these fields are covered in validate-tree.test.mjs.)
  const flow = createFlow(real);
  assert.equal(flow.prepNode.id, 'q-empty');
  const leaf = nodeById(flow, flow.prepNode.cantEmptyTo);
  assert.equal(leaf.partial, true);
  assert.equal(leaf.bin, 'garbage');
  assert.ok(leaf.note.length > 10, 'gave-up feedback comes from the leaf note');
  assert.equal(flow.prepNode.scrapsTo, 'green');
  assert.equal(
    nodeById(flow, byId('water-bottle').exitNode).note,
    'Keep lids on plastic containers. Take metal lids off glass jars.'
  );
  assert.deepEqual(validateData(real).errors, []);
});

test('every action in items.json has a tool label, a done line and a nothing-to-do line', () => {
  for (const a of real.actions) {
    assert.notEqual(toolLabel(a), a, `${a}: tool button would show the raw id`);
    assert.notEqual(actionDoneText(a), 'Done.', `${a}: no done text`);
    assert.notEqual(nothingToDoText(a), 'Nothing to do.', `${a}: no nothing-to-do text`);
  }
  assert.equal(toolLabel('remove-lid'), 'Lid Off');
  assert.equal(actionDoneText('remove-lid'), 'Lid off.');
});

test('prep copy', () => {
  assert.deepEqual(stateChips({ liquid: true, lid: false }), ['Has liquid', 'Lid Off']);
  assert.deepEqual(stateChips({ lid: true }), []);
  assert.ok(prepHeading('wrong', 'Green Bin').includes('Green Bin'));
  assert.ok(!/wrong/i.test(prepHeading('wrong', 'Green Bin')));
  assert.equal(nextTimeSentence(['lid']), 'Next time: put the lid on.');  assert.equal(toolLabel('pour'), 'Pour Out');
});

test('scorePrep: glass jar with removed lid and scraped food gets full marks', () => {
  const jar = byId('sauce-jar');

  const r = scorePrep(jar, doAll(jar), jar.bin);

  assert.equal(r.outcome, 'correct');
  assert.equal(r.correct, true);
  assert.equal(r.points, POINTS.correct);
  assert.deepEqual(r.pending, []);
});

test('the glass jar is finished by the button actions alone: Remove lid, then Scrape (the buttons and the drag reach the same state)', () => {
  const jar = byId('sauce-jar');
  let s = createItemState(jar);
  assert.deepEqual(pendingSteps(jar, s), ['remove-lid', 'scrape']);
  s = applyAction(s, 'remove-lid').state;
  assert.equal(s.lid, false, 'the lid is off');
  assert.deepEqual(pendingSteps(jar, s), ['scrape']);
  s = applyAction(s, 'scrape').state;
  assert.deepEqual(pendingSteps(jar, s), []);
  const r = scorePrep(jar, s, jar.bin);
  assert.equal(r.correct, true);
});

test('the lid can only come off once: Remove lid does nothing when the lid is already off', () => {
  const jar = byId('sauce-jar');
  const off = applyAction(createItemState(jar), 'remove-lid').state;
  assert.deepEqual(applyAction(off, 'remove-lid'), { state: off, changed: false });
});

test('result titles: "Can\'t empty it now" reads "✓ That’s OK" (round 18)', async () => {
  const { resultTitle } = await import('../js/text.js');
  assert.equal(resultTitle('gave-up', true), '✓ That’s OK');
  assert.equal(resultTitle('correct', true), '✓ Right!');
  assert.equal(resultTitle('wrong', false), '↻ Not quite');
});

// ---- Lid twists (0.5.0) ----

test('lid twist: the water bottle starts full with its lid on: off, empty, back on', () => {
  const bottle = byId('water-bottle');
  let s = createItemState(bottle);
  assert.deepEqual(s, { liquid: true, lid: true });
  assert.equal(blockedReason(s, 'pour'), 'remove-lid-first', 'no pouring with the lid on');
  assert.equal(applyAction(s, 'pour').changed, false);
  assert.deepEqual(pendingSteps(bottle, s), ['pour'], 'only the last lid step counts, and the lid is on');
  s = applyAction(s, 'remove-lid').state;
  assert.deepEqual(pendingSteps(bottle, s), ['pour', 'lid']);
  s = applyAction(s, 'pour').state;
  assert.equal(scorePrep(bottle, s, 'blue').outcome, 'partial', 'lid left off');
  s = applyAction(s, 'lid').state;
  assert.deepEqual(pendingSteps(bottle, s), []);
  assert.equal(scorePrep(bottle, s, 'blue').outcome, 'correct');
});

test('lid twist: the coffee cup lid comes off and stays off', () => {
  const cup = byId('coffee-cup');
  let s = createItemState(cup);
  assert.deepEqual(s, { liquid: true, lid: true });
  s = applyAction(s, 'remove-lid').state;
  s = applyAction(s, 'pour').state;
  assert.equal(scorePrep(cup, s, 'blue').outcome, 'correct');
  const lidBack = applyAction(s, 'lid').state;
  assert.equal(lidBack.lid, true);
  assert.equal(scorePrep(cup, lidBack, 'blue').outcome, 'partial', 'a paper cup goes in with its lid off');
  assert.deepEqual(scorePrep(cup, lidBack, 'blue').pending, ['remove-lid']);
});

test('round 20: every lidded item starts with its lid on, and emptying is blocked until it is off', () => {
  const lidded = real.items.filter((i) => i.start && 'lid' in i.start);
  assert.ok(lidded.length >= 4);
  for (const it of lidded) {
    const s = createItemState(it);
    assert.equal(s.lid, true, `${it.id} starts capped`);
    const empty = s.food ? 'scrape' : 'pour';
    assert.equal(blockedReason(s, empty), 'remove-lid-first', `${it.id}: ${empty} waits for the lid`);
  }
});

test('round 20: emptying with the lid on explains itself in Bin Day levels 1 and 2 only', () => {
  const src = readFileSync(new URL('../js/modes/station.js', import.meta.url), 'utf8');
  assert.match(src, /LID_HINT_MAX_LEVEL = 2;/);
  assert.match(src, /if \(emptyBlocked\(state\)\) \{[\s\S]*?if \(!lidHintFor\(item\)\) return;/, 'a harder level ignores the tap');
});

test('round 20: the next-step line says to take the lid off first when emptying waits for it', () => {
  const src = readFileSync(new URL('../js/modes/prep-sort.js', import.meta.url), 'utf8');
  assert.match(src, /blockedReason\(state, steps\[0\]\) === 'remove-lid-first'\) return nextStepText\(\['remove-lid'\]\)/);
  assert.equal(nextStepText(['remove-lid']), 'Remove the lid.');
});

test('round 21: one Empty button pours and scrapes, waits for the lid, and replaces Pour Out and Scrape', async () => {
  const { emptyActions, emptyBlocked } = await import('../js/modes/station.js');
  const { toolsForLevel } = await import('../js/modes/prep-sort.js');
  assert.deepEqual(emptyActions({ liquid: true, food: true }), ['pour', 'scrape']);
  assert.deepEqual(emptyActions({ food: true }), ['scrape']);
  assert.deepEqual(emptyActions({ liquid: false }), []);
  assert.equal(emptyBlocked({ liquid: true, lid: true }), true);
  assert.equal(emptyBlocked({ liquid: true, lid: false }), false);
  const tools = toolsForLevel(real, 1);
  assert.ok(tools.includes('empty') && !tools.includes('pour') && !tools.includes('scrape') && !tools.includes('rinse'));
  assert.equal(new Set(tools).size, tools.length);
  assert.equal(toolLabel('empty'), 'Empty');
});

test('round 21: the short messages, the same for every item', () => {
  assert.equal(actionDoneText('pour'), 'Emptied.');
  assert.equal(actionDoneText('scrape'), 'Emptied.');
  assert.equal(actionDoneText('tape'), 'Ends taped.');
  assert.equal(actionDoneText('flip'), 'Label read.');
  assert.equal(nothingToDoText('remove-lid'), 'No lid to remove.');
  assert.equal(nothingToDoText('pour'), '', 'already empty: no message');
  assert.equal(nothingToDoText('flip'), '', 'label already read: no message');
});

test('round 22: three tools (Empty, one lid toggle, Tape Ends); Read label is a link, not a tool', async () => {
  const { lidActionFor } = await import('../js/modes/station.js');
  const { toolsForLevel } = await import('../js/modes/prep-sort.js');
  for (const level of [1, 2, 3, 4]) assert.deepEqual(toolsForLevel(real, level), ['empty', 'lid', 'tape']);
  assert.equal(lidActionFor({ lid: true }), 'remove-lid');
  assert.equal(lidActionFor({ lid: false }), 'lid');
  assert.equal(lidActionFor({}), 'lid', 'no lid: the button reads Lid On and says there is no lid');
  assert.equal(nothingToDoText('lid'), 'No lid to put on.');
  assert.equal(toolLabel(lidActionFor({ lid: true })), 'Lid Off');
  assert.equal(toolLabel(lidActionFor({ lid: false })), 'Lid On');
});

test('the Bin Day score line (round 25b): the points, then what cost points', async () => {
  const { scoreLineParts } = await import('../js/text.js');
  assert.deepEqual(scoreLineParts({ points: 8, wrongTaps: 2 }), { score: '+8', why: '(−2 for 2 wrong taps)' });
  assert.deepEqual(scoreLineParts({ points: 5, missedSteps: 1 }), { score: '+5', why: '(−5 for a missed step)' });
  assert.deepEqual(scoreLineParts({ points: 4, missedSteps: 1, wrongTaps: 1 }), { score: '+4', why: '(−5 for a missed step, −1 for a wrong tap)' });
  assert.deepEqual(scoreLineParts({ points: 10 }), { score: '+10', why: '' });
  assert.deepEqual(scoreLineParts({ points: 0, wrongTaps: 3, wrongBin: true }), { score: '+0', why: '' });
  const aa = byId('aa-batteries');
  assert.equal(scorePrep(aa, createItemState(aa), aa.bin).missedSteps, 1);
});
