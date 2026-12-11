// The guided tutorials' data (SPEC.md 15.4): targets are real controls, events are real,
// the coffee cup walks to its Blue Bin leaf with the guide's answers, and intros are short.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { TUTORIALS } from '../js/tutorials/tutorial-data.js';
import { GUIDE_EVENTS } from '../js/guide/bus.js';
import { checkSteps } from '../js/guide/steps.js';
import { createFlow, startWalk, answerWalk } from '../js/flow.js';
import { chapterOfItem } from '../js/levels.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const FIXED = new Set(['next', 'item', 'question', 'sink', 'tilt', 'cap', 'neck']);

// Every target name a mode can put on a control (SPEC 15.4 data-guide).
function validTargets() {
  const names = new Set(FIXED);
  for (const b of data.bins) names.add(`bin-${b.id}`);
  for (const a of data.actions) names.add(`tool-${a}`);
  names.add('answer-yes');
  names.add('answer-no');
  for (const n of data.flowNodes) if (n.type === 'choice') for (const o of n.options) names.add(`choice-${o.answer}`);
  return names;
}

test('every guide step has text, targets that are real controls, and a known event', () => {
  for (const [mode, t] of Object.entries(TUTORIALS)) {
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

test('Learn the Rules: the coffee cup example walks to its Blue Bin leaf with the guide\'s answers', () => {
  const t = TUTORIALS['ask-questions'];
  assert.equal(t.exampleItemId, 'coffee-cup');
  const item = data.items.find((i) => i.id === t.exampleItemId);
  const flow = createFlow(data);
  let walk = startWalk(flow, item, chapterOfItem(data, item));
  for (const s of t.guide) {
    if (s.wait.type !== 'event') continue;
    const target = s.targets[0];
    if (target === 'next') continue;
    const answer = target.startsWith('choice-') ? target.slice('choice-'.length) : target.slice('answer-'.length);
    walk = answerWalk(flow, walk, answer);
  }
  assert.equal(walk.done, true);
  assert.equal(walk.leaf?.id, 'leaf-packaging-blue');
  assert.equal(walk.outcome, 'correct');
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
  for (const [mode, t] of Object.entries(TUTORIALS)) {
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

test('round 10: every tutorial opens by pointing at the item (a "read this" step), and every Learn answer is explained first', () => {
  for (const [mode, t] of Object.entries(TUTORIALS)) {
    assert.equal(t.guide[0].wait.type, 'next', `${mode}: first step is a read-this step`);
    assert.ok(t.guide[0].targets.includes('item'), `${mode}: first step points at the item`);
  }
  const learn = TUTORIALS['ask-questions'].guide;
  learn.forEach((s, i) => {
    if (s.wait.type !== 'event' || s.targets.includes('next')) return;
    assert.equal(learn[i - 1]?.wait.type, 'next', `Learn step ${i + 1} (${s.text}) is explained by the step before it`);
  });
});
