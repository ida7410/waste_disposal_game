// The guided tutorials' data (SPEC.md 15.4): targets are real controls, events are real,
// the coffee cup walks to its Blue Bin leaf with the walkthrough's answers, and intros are short.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TUTORIALS } from '../js/tutorials/tutorial-data.js';
import { GUIDE_EVENTS } from '../js/guide/bus.js';
import { checkSteps } from '../js/guide/steps.js';
import { createFlow, startWalk, answerWalk, currentPrompt } from '../js/flow.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const FIXED = new Set(['next', 'item', 'question']);

// The coach tutorials (Bin Day). Learn the Rules and Which Bin? (round 28) are walkthroughs, not the coach.
const COACH = Object.entries(TUTORIALS).filter(([, t]) => Array.isArray(t.guide));

// Every target name a mode can put on a control (SPEC 15.4 data-guide).
function validTargets() {
  const names = new Set(FIXED);
  for (const b of data.bins) names.add(`bin-${b.id}`);
  for (const a of [...data.actions, 'empty']) names.add(`tool-${a}`);
  return names;
}

test('every guide step has text, targets that are real controls, and a known event', () => {
  for (const [mode, t] of COACH) {
    assert.deepEqual(checkSteps(t.guide), [], mode);
    const valid = validTargets();
    for (const s of t.guide) {
      for (const target of s.targets) assert.ok(valid.has(target), `${mode}: "${target}" is not a control`);
      if (s.wait.type === 'event') assert.ok(GUIDE_EVENTS.includes(s.wait.event), `${mode}: ${s.wait.event}`);
    }
  }
});

test('Bin Day (round 29): a walkthrough: Empty, then the Blue Bin; the pop can is empty after the prep page', async () => {
  const { createItemState, applyAction } = await import('../js/state.js');
  const t = TUTORIALS['prep-sort'];
  assert.equal(t.guide, undefined, 'no coach steps');
  const w = t.walkthrough;
  assert.equal(w.meet.length, 3);
  assert.ok(w.meet[0].startsWith('Look at the item'));
  assert.deepEqual(w.prep.map((p) => [p.action, p.tool]), [['pour', 'empty']]);
  assert.ok(w.prep[0].tip.includes('Tap **Empty**'));
  assert.ok(w.tip.includes('Tap **Blue Bin**'));
  const item = data.items.find((i) => i.id === t.exampleItemId);
  assert.equal(item.bin, 'blue');
  let s = createItemState(item);
  assert.equal(s.liquid, true);
  for (const p of w.prep) s = applyAction(s, p.action).state;
  assert.equal(s.liquid, false);
  for (const p of w.prep) assert.ok([...data.actions, 'empty'].includes(p.tool), `${p.tool} is a tool`);
});

test('Learn the Rules: the walkthrough walks the coffee cup to its Blue Bin leaf with its right answers', () => {
  const t = TUTORIALS['ask-questions'];
  assert.equal(t.exampleItemId, 'coffee-cup');
  const item = data.items.find((i) => i.id === t.exampleItemId);
  const flow = createFlow(data);
  const walk = walkThrough(flow, item, t.walkthrough.steps);
  assert.equal(walk.done, true);
  assert.equal(walk.leaf?.id, 'leaf-packaging-blue');
  assert.equal(walk.outcome, 'correct');
  assert.equal(walk.prepped, true, 'the cup is emptied on the way (Can you empty it now? Yes)');
});

test('Learn the Rules: every right answer is an option the flow offers on its page', () => {
  const t = TUTORIALS['ask-questions'];
  const item = data.items.find((i) => i.id === t.exampleItemId);
  const flow = createFlow(data);
  t.walkthrough.steps.forEach((s, k) => {
    const prompt = currentPrompt(flow, walkThrough(flow, item, t.walkthrough.steps.slice(0, k)));
    assert.ok(prompt.options.some((o) => o.answer === s.right), `page ${k + 1}: "${s.right}" is not an option`);
  });
});

test('Learn the Rules: the walkthrough has 3 meet points, a tip on every question, and names no bin in its own text', () => {
  const w = TUTORIALS['ask-questions'].walkthrough;
  assert.equal(w.meet.length, 3);
  for (const s of w.steps) assert.ok(s.tip && s.tip.length > 0, 'every question has a tip');
  assert.ok(!/Bin/.test(JSON.stringify(w)), 'the bin comes from items.json (the result card), not from the copy');
});

test('the intros are 2 to 3 short lines (SPEC 15.4)', () => {
  for (const [mode, t] of Object.entries(TUTORIALS)) {
    assert.ok(t.rules.length >= 2 && t.rules.length <= 3, `${mode}: ${t.rules.length} lines`);
  }
});

test('the Which Bin? example is still the banana peel, and Bin Day is the pop can (round 20: no lid in the first try)', () => {
  assert.equal(TUTORIALS['quick-sort'].exampleItemId, 'banana-peel');
  assert.equal(TUTORIALS['prep-sort'].exampleItemId, 'pop-can');
});

test('the copy names the real button: a step that waits for Next says {label}, filled from the control', async () => {
  const { fillLabel } = await import('../js/guide/steps.js');
  for (const [mode, t] of COACH) {
    for (const s of t.guide) {
      if (!s.targets.includes('next')) continue;
      assert.ok(s.text.includes('{label}'), `${mode}: "${s.text}" should use {label}`);
      assert.ok(!/Tap \*\*Next\*\*|tap \*\*Next\*\*/.test(s.text), `${mode}: hard-coded Next`);
      if (s.short) assert.ok(s.short.includes('{label}'), `${mode}: short text uses {label}`);
    }
  }
  assert.equal(fillLabel('Tap **{label}**.', 'Finish tutorial'), 'Tap **Finish tutorial**.');
});

test('round 10: every coach tutorial opens by pointing at the item (a "read this" step), and every coach step is an event or a read-this', () => {
  for (const [mode, t] of COACH) {
    assert.equal(t.guide[0].wait.type, 'next', `${mode}: first step is a read-this step`);
    assert.ok(t.guide[0].targets.includes('item'), `${mode}: first step points at the item`);
  }
});

// Answers the walk with each step's right answer, in order (what the walkthrough does when the player taps right).
function walkThrough(flow, item, steps) {
  let walk = startWalk(flow, item);
  for (const s of steps) walk = answerWalk(flow, walk, s.right);
  return walk;
}

test('Which Bin? (round 28): a walkthrough, not the coach: Look at the item first, then the banana peel and food scraps', () => {
  const t = TUTORIALS['quick-sort'];
  assert.equal(t.guide, undefined, 'no coach steps');
  const w = t.walkthrough;
  assert.equal(w.meet.length, 3);
  assert.ok(w.meet[0].startsWith('Look at the item'));
  assert.ok(w.meet[1].includes('banana peel') && w.meet[2].includes('food scraps'));
  assert.ok(w.tip.includes('Tap **Green Bin**'));
  const item = data.items.find((i) => i.id === t.exampleItemId);
  assert.equal(item.bin, 'green', 'the right bin is the item\'s own bin');
  assert.ok(data.bins.some((b) => b.id === item.bin && b.label === 'Green Bin'));
});
