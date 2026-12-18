// js/sort-my-item.js: Sort My Item's questions, Back One Step, Start Over and the bin at the end (SPEC 17.7b), and the
// prep node's optional `askQuestion` (SPEC 8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFlow } from '../js/flow.js';
import { startSort, sortPrompt, sortAnswer, sortBack, answeredCount, sortResult } from '../js/sort-my-item.js';
import { validateData } from '../js/validate-core.js';
import { emptyTipText, nameList } from '../js/text.js';

const real = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const flow = createFlow(real);
const clone = (x) => JSON.parse(JSON.stringify(x));
const walk = (answers) => answers.reduce((s, a) => sortAnswer(flow, s, a), startSort(flow));

test('starts at the first question of the tree, with Yes and No', () => {
  const s = startSort(flow);
  const p = sortPrompt(flow, s);
  assert.equal(p.text, real.flowNodes.find((n) => n.id === real.flowStart).question);
  assert.deepEqual(p.options.map((o) => o.label), ['Yes', 'No']);
  assert.equal(answeredCount(s), 0);
  assert.equal(sortResult(real, flow, s), null);
});

test('the emptying question is one question: Yes goes on with the tip, No ends at the can\'t-empty leaf', () => {
  const atPrep = walk(['no', 'no', 'no', 'no', 'yes']);
  const prep = flow.prepNode;
  assert.equal(atPrep.at, prep.id);
  const p = sortPrompt(flow, atPrep);
  assert.equal(p.text, 'Is it empty, or can you empty it now?');
  assert.deepEqual(p.options.map((o) => o.answer), ['ready', 'cant-empty']);
  assert.deepEqual(p.options.map((o) => o.label), ['Yes', 'No, I Can’t Empty It']);

  const ready = sortAnswer(flow, atPrep, 'ready');
  assert.equal(ready.at, prep.ifReady);
  assert.equal(ready.tip, true);
  assert.equal(sortAnswer(flow, ready, 'no').tip, false);

  const cant = sortAnswer(flow, atPrep, 'cant-empty');
  const r = sortResult(real, flow, cant);
  assert.equal(r.leaf.id, prep.cantEmptyTo);
  assert.equal(r.bin.id, 'garbage');
  assert.match(r.note, /Carry it until you can empty it/);
});

test('without askQuestion the emptying step asks the node\'s question; without cantEmptyTo only Yes is offered', () => {
  const data = clone(real);
  const node = data.flowNodes.find((n) => n.type === 'prep');
  delete node.askQuestion;
  delete node.cantEmptyTo;
  const f = createFlow(data);
  const s = ['no', 'no', 'no', 'no', 'yes'].reduce((st, a) => sortAnswer(f, st, a), startSort(f));
  const p = sortPrompt(f, s);
  assert.equal(p.text, node.question);
  assert.deepEqual(p.options.map((o) => o.answer), ['ready']);
});

test('a clean pop can ends in the Blue Bin with its note and other game items from the same rule', () => {
  const s = walk(['no', 'no', 'no', 'no', 'yes', 'ready', 'no']);
  const r = sortResult(real, flow, s);
  assert.equal(r.leaf.id, 'leaf-packaging-blue');
  assert.equal(r.bin.id, 'blue');
  assert.ok(r.note);
  assert.ok(r.also.length > 0 && r.also.length <= 3);
  assert.ok(r.also.every((it) => it.exitNode === 'leaf-packaging-blue' && it.exception !== true));
  assert.equal(sortPrompt(flow, s), null);
});

test('Back One Step undoes the last answer (tip included); at the start it changes nothing', () => {
  const s0 = startSort(flow);
  assert.equal(sortBack(s0), s0);
  const atPrep = walk(['no', 'no', 'no', 'no', 'yes']);
  const ready = sortAnswer(flow, atPrep, 'ready');
  const after = sortAnswer(flow, ready, 'no');
  const back = sortBack(after);
  assert.equal(back.at, ready.at);
  assert.equal(back.tip, true);
  assert.equal(sortBack(back).at, atPrep.at);
  assert.equal(answeredCount(after), 7);
});

test('every leaf can be reached, and every leaf has a bin', () => {
  for (const id of flow.routes.keys()) {
    const leaf = flow.nodes.get(id);
    if (leaf.type !== 'leaf') continue;
    const s = flow.routes.get(id).reduce((st, step) => sortAnswer(flow, st, step.answer), startSort(flow));
    const r = sortResult(real, flow, s);
    assert.equal(r?.leaf.id, id);
    assert.ok(r.bin, `${id} has a bin`);
  }
});

test('an answer the node does not have changes nothing', () => {
  const s = startSort(flow);
  assert.equal(sortAnswer(flow, s, 'maybe'), s);
});

test('the validator checks askQuestion', () => {
  const data = clone(real);
  data.flowNodes.find((n) => n.type === 'prep').askQuestion = '  ';
  assert.ok(validateData(data).errors.some((e) => /askQuestion/.test(e)));
  assert.deepEqual(validateData(real).errors, []);
});

test('the tip and name list read as sentences', () => {
  assert.equal(emptyTipText({ liquidTo: 'sink', scrapsLabel: 'Green Bin' }), 'First, pour any liquid into the sink and scrape any food into the Green Bin.');
  assert.equal(nameList(['A']), 'A');
  assert.equal(nameList(['A', 'B', 'C']), 'A, B, C');
});
