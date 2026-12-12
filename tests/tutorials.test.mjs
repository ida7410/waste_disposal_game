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
const FIXED = new Set(['next', 'item', 'question', 'sink', 'tilt', 'cap', 'neck']);

// The coach tutorials (Which Bin?, Bin Day). Learn the Rules is a walkthrough, not the coach.
const COACH = Object.entries(TUTORIALS).filter(([mode]) => mode !== 'ask-questions');

// Every target name a mode can put on a control (SPEC 15.4 data-guide).
function validTargets() {
  const names = new Set(FIXED);
  for (const b of data.bins) names.add(`bin-${b.id}`);
  for (const a of data.actions) names.add(`tool-${a}`);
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

test('Bin Day: a button alternative is named in the step and counts as its target, so buttons alone can finish it', () => {
  // The "read this" steps (Next in the bubble) don't act on the bottle; the actions are checked in order.
  const steps = TUTORIALS['prep-sort'].guide.filter((s) => s.wait.type === 'event');
  const bubbles = steps.map((s) => s.text);
  assert.ok(bubbles[0].includes('Pour out') && steps[0].targets.includes('tool-pour'));
  assert.ok(bubbles[1].includes('Pour out') && steps[1].targets.includes('tool-pour'));
  assert.ok(bubbles[2].includes('Put lid on') && steps[2].targets.includes('tool-lid'));
  assert.ok(steps[3].targets.includes('bin-blue'));
  assert.ok(steps[4].targets.includes('next'));
  assert.equal(steps[1].doneIf.event, 'poured', 'a pour made with the button already counts for the tilt step');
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
    if (prompt.kind === 'choice') {
      assert.deepEqual(Object.keys(s.short ?? {}).sort(), prompt.options.map((o) => o.answer).sort(), `page ${k + 1}: a short example per option`);
    }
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

test('the Which Bin? example is still the banana peel, and Bin Day is still the water bottle (their levels are unchanged)', () => {
  assert.equal(TUTORIALS['quick-sort'].exampleItemId, 'banana-peel');
  assert.equal(TUTORIALS['prep-sort'].exampleItemId, 'water-bottle');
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

test('Bin Day tilt: a circular turn is the copy, the handle is labelled Tilt, and Show me goes round the bottle', () => {
  const tilt = TUTORIALS['prep-sort'].guide.find((s) => s.wait.event === 'poured');
  assert.equal(tilt.text, 'Turn the handle around the bottle to pour it out, or tap **Pour out**.');
  assert.deepEqual(tilt.showMe, { kind: 'arc', from: 'tilt', around: 'bottle' });
  assert.ok(tilt.targets.includes('tilt') && tilt.targets.includes('tool-pour'));
});

test('the tilt handle shows the word Tilt (SPEC 15.3: no icon-only controls)', () => {
  const station = readFileSync(new URL('../js/modes/station.js', import.meta.url), 'utf8');
  assert.ok(/class: 'tilt-label' \}, 'Tilt'/.test(station), 'a visible Tilt label on the handle');
  assert.ok(/data-guide': 'bottle'|'data-guide': 'bottle'/.test(station), 'the bottle is named for Show me');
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
