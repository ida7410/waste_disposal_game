// The guide's logic (SPEC.md 15.4): the bus, the gate, step judging and the seen flag. No DOM.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { emitGuide, onGuide, setGate, guideAllows, targetOf, GUIDE_EVENTS } from '../js/guide/bus.js';
import { judge, alreadyDone, firstOpen, gateFor, checkSteps, isInfo } from '../js/guide/steps.js';
import { markTutorialSeen, tutorialSeen, stepOpensTo, SEEN_KEY } from '../js/guide/seen.js';

const answerStep = { text: 'Tap No.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } };
const timerStep = { text: 'Look.', targets: [], wait: { type: 'timer', ms: 2000 } };
const pourStep = {
  text: 'Tilt it.', targets: ['tilt', 'tool-pour'], wait: { type: 'event', event: 'poured' }, doneIf: { event: 'poured' },
};

test('a step is done by its event from one of its targets; another control is "wrong"; another event is ignored', () => {
  assert.equal(judge(answerStep, { type: 'answered', target: 'answer-no' }), 'done');
  assert.equal(judge(answerStep, { type: 'answered', target: 'answer-yes' }), 'wrong');
  assert.equal(judge(answerStep, { type: 'poured', target: 'answer-no' }), 'ignore');
  assert.equal(judge(timerStep, { type: 'answered', target: 'answer-no' }), 'ignore', 'a timer step waits for time, not taps');
});

test('a button alternative named in the bubble counts as the target', () => {
  assert.equal(judge(pourStep, { type: 'poured', target: 'tool-pour' }), 'done');
  assert.equal(judge(pourStep, { type: 'poured', target: 'tilt' }), 'done');
});

test('a step already done earlier in the guide is skipped (a pour made with the button before the tilt step)', () => {
  const steps = [answerStep, pourStep, answerStep];
  assert.equal(alreadyDone(pourStep, [{ type: 'poured', target: 'tool-pour' }]), true);
  assert.equal(alreadyDone(pourStep, [{ type: 'answered', target: 'answer-no' }]), false);
  assert.equal(firstOpen(steps, 1, [{ type: 'poured', target: 'tool-pour' }]), 2);
  assert.equal(firstOpen(steps, 1, []), 1);
  assert.equal(firstOpen(steps, 3, []), 3, 'past the end: nothing left');
});

test('the gate lets only the open step\'s targets act; outside a guide everything is allowed', () => {
  assert.equal(guideAllows('answer-no'), true, 'no gate set');
  setGate(gateFor(answerStep));
  try {
    assert.equal(guideAllows('answer-no'), true);
    assert.equal(guideAllows('answer-yes'), false);
    setGate(gateFor(timerStep));
    assert.equal(guideAllows('answer-no'), false, 'a timer step lets nothing act');
  } finally {
    setGate(null);
  }
  assert.equal(guideAllows('answer-yes'), true, 'cleared');
});

test('the bus delivers each event with the target that caused it, and unsubscribing stops it', () => {
  const seen = [];
  const off = onGuide((e) => seen.push(e));
  emitGuide('answered', targetOf.answer('no'));
  off();
  emitGuide('next', 'next');
  assert.deepEqual(seen, [{ type: 'answered', target: 'answer-no' }]);
});

test('a listener that throws does not stop the others', () => {
  const seen = [];
  const bad = onGuide(() => { throw new Error('boom'); });
  const good = onGuide((e) => seen.push(e.type));
  const warn = console.warn;
  console.warn = () => {};
  try {
    emitGuide('binned', 'bin-blue');
  } finally {
    console.warn = warn;
    bad();
    good();
  }
  assert.deepEqual(seen, ['binned']);
});

test('target names: bin-, answer-, choice-, tool- (SPEC 15.4 data-guide)', () => {
  assert.equal(targetOf.bin('green'), 'bin-green');
  assert.equal(targetOf.answer('no'), 'answer-no');
  assert.equal(targetOf.choice('packaging'), 'choice-packaging');
  assert.equal(targetOf.tool('lid'), 'tool-lid');
});

test('checkSteps: a step needs text, targets, and a known event or a timer', () => {
  assert.deepEqual(checkSteps([answerStep, timerStep, pourStep]), []);
  assert.ok(checkSteps([{ text: 'x', targets: [], wait: { type: 'event', event: 'jumped' } }])[0].includes('unknown event'));
  assert.ok(checkSteps([{ text: '', targets: [], wait: { type: 'timer', ms: 1 } }])[0].includes('no text'));
  assert.ok(checkSteps([{ text: 'x', targets: [], wait: { type: 'timer', ms: 0 } }])[0].includes('timer needs ms'));
  for (const e of GUIDE_EVENTS) assert.ok(checkSteps([{ text: 'x', targets: [], wait: { type: 'event', event: e } }]).length === 0, e);
});

test('the seen flag: set by Skip or by finishing, per mode, and tolerant of blocked storage', () => {
  const data = new Map();
  const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.equal(tutorialSeen('quick-sort', store), false);
  markTutorialSeen('quick-sort', store);
  assert.equal(tutorialSeen('quick-sort', store), true);
  assert.equal(tutorialSeen('prep-sort', store), false, 'per mode');
  assert.ok(data.has(SEEN_KEY) && SEEN_KEY.startsWith('sortright.'), 'one sortright.* key');
  const blocked = { getItem: () => { throw new Error('denied'); }, setItem: () => { throw new Error('denied'); } };
  assert.doesNotThrow(() => markTutorialSeen('quick-sort', blocked));
  assert.equal(tutorialSeen('quick-sort', blocked), false);
});

test('a step opens to its tutorial the first time, then straight to its levels; "How to play" is always there', () => {
  const data = new Map();
  const store = { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v) };
  assert.equal(stepOpensTo('ask-questions', store), 'tutorial', 'first time: the tutorial');
  markTutorialSeen('ask-questions', store);
  assert.equal(stepOpensTo('ask-questions', store), 'levels', 'seen: straight to the level list');
  assert.equal(stepOpensTo('quick-sort', store), 'tutorial', 'another step is still new');
});

test('round 10: a "read this" step (wait: next) is valid, waits for the bubble\'s Next, and lets nothing on the page act', () => {
  const info = { text: 'Look at the item.', targets: ['item'], wait: { type: 'next' } };
  assert.deepEqual(checkSteps([info]), []);
  assert.equal(isInfo(info), true);
  assert.equal(isInfo(answerStep), false);
  assert.equal(judge(info, { type: 'answered', target: 'item' }), 'ignore');
  assert.equal(gateFor(info)('item'), false);
  assert.deepEqual(checkSteps([{ text: 'x', targets: [], wait: { type: 'nope' } }]), ['step 1: wait must be an event, a timer or next']);
});
