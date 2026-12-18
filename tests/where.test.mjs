// js/where.js: What Goes Where groups and one item's route (SPEC 17.7a), and the leaf `rule` field (SPEC 8).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createFlow, routeTo } from '../js/flow.js';
import { whereGoes, routeLines, EXAMPLES_PER_RULE } from '../js/where.js';
import { validateData } from '../js/validate-core.js';

const real = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const flow = createFlow(real);
const byId = (id) => real.items.find((it) => it.id === id);
const clone = (x) => JSON.parse(JSON.stringify(x));

test('every leaf in the real data has a rule line', () => {
  for (const n of real.flowNodes.filter((n) => n.type === 'leaf')) {
    assert.ok(typeof n.rule === 'string' && n.rule.trim(), `${n.id} has no rule`);
  }
});

test('What Goes Where: bins in data order, each rule under its leaf\'s bin, every leaf listed once', () => {
  const groups = whereGoes(real, flow);
  const binOrder = real.bins.map((b) => b.id).filter((id) => groups.some((g) => g.bin.id === id));
  assert.deepEqual(groups.map((g) => g.bin.id), binOrder);
  const leaves = groups.flatMap((g) => g.rules.map((r) => r.leaf));
  assert.equal(new Set(leaves).size, leaves.length);
  assert.equal(leaves.length, real.flowNodes.filter((n) => n.type === 'leaf').length);
  for (const g of groups) {
    for (const r of g.rules) assert.equal(real.flowNodes.find((n) => n.id === r.leaf).bin, g.bin.id);
  }
});

test('What Goes Where: rules in question order, so Yes comes before No at the first question they part', () => {
  const garbage = whereGoes(real, flow).find((g) => g.bin.id === 'garbage').rules.map((r) => r.leaf);
  const firstStep = (leaf) => routeTo(flow, leaf).length;
  assert.ok(garbage.length > 1);
  // The tissue rule (under "Is it paper or cardboard?" Yes) comes before anything under packaging; "anything else" last.
  assert.equal(garbage[0], 'leaf-tissue-garbage');
  assert.equal(garbage.at(-1), 'leaf-other-garbage');
  assert.ok(firstStep(garbage[0]) > 0);
});

test('What Goes Where: up to three examples per rule, only items that end at that leaf, easiest first', () => {
  for (const g of whereGoes(real, flow)) {
    for (const r of g.rules) {
      assert.ok(r.examples.length <= EXAMPLES_PER_RULE);
      for (const it of r.examples) assert.equal(it.exitNode, r.leaf);
      const levels = r.examples.map((it) => it.level);
      assert.deepEqual(levels, [...levels].sort((a, b) => a - b));
    }
  }
  const plastic = whereGoes(real, flow).flatMap((g) => g.rules).find((r) => r.leaf === 'leaf-plastic-blue');
  assert.deepEqual(plastic.examples, []);
});

test('What Goes Where: a leaf with no rule is left out, and an exception item is never an example', () => {
  const data = clone(real);
  delete data.flowNodes.find((n) => n.id === 'leaf-deposit').rule;
  assert.ok(!whereGoes(data).some((g) => g.bin.id === 'deposit'));
  const item = data.items.find((it) => it.exitNode === 'leaf-special');
  item.exception = true;
  const special = whereGoes(data).find((g) => g.bin.id === 'special').rules[0];
  assert.ok(!special.examples.some((it) => it.id === item.id));
});

test('route lines: a battery is one Yes', () => {
  assert.deepEqual(routeLines(flow, byId('aa-batteries')), [
    { question: 'Is it a battery, electronics or hazardous waste?', answer: 'yes' },
  ]);
});

test('route lines: a full water bottle answers No to "Is it empty?", then Yes to "Can you empty it now?"', () => {
  const lines = routeLines(flow, byId('water-bottle'));
  const empty = real.flowNodes.find((n) => n.type === 'prep');
  const i = lines.findIndex((l) => l.question === empty.question);
  assert.deepEqual(lines[i], { question: empty.question, answer: 'no' });
  assert.deepEqual(lines[i + 1], { question: empty.prepQuestion, answer: 'yes' });
  assert.equal(lines.at(-1).answer, 'no'); // not labelled compostable
  assert.deepEqual(lines.slice(0, 4).map((l) => l.answer), ['no', 'no', 'no', 'no']);
});

test('route lines: an empty item answers Yes to "Is it empty?" once', () => {
  const lines = routeLines(flow, byId('chip-bag'));
  const empty = real.flowNodes.find((n) => n.type === 'prep');
  assert.deepEqual(lines.filter((l) => l.question === empty.question || l.question === empty.prepQuestion),
    [{ question: empty.question, answer: 'yes' }]);
});

test('route lines: every item has a route that starts at the first question', () => {
  const first = real.flowNodes.find((n) => n.id === real.flowStart).question;
  for (const it of real.items) {
    const lines = routeLines(flow, it);
    assert.ok(lines.length > 0, it.id);
    assert.equal(lines[0].question, first);
  }
});

test('validator: a leaf rule must be text when it is there', () => {
  const data = clone(real);
  data.flowNodes.find((n) => n.id === 'leaf-deposit').rule = '  ';
  assert.ok(validateData(data).errors.some((e) => e.includes('leaf-deposit') && e.includes('rule')));
  delete data.flowNodes.find((n) => n.id === 'leaf-deposit').rule;
  assert.ok(!validateData(data).errors.some((e) => e.includes('rule')));
});
