// js/dom.js fill(): replacing children skips null and false, so no "null" shows on screen (Sort My Item, Dec 18).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fill } from '../js/dom.js';

const fakeParent = () => ({ kids: null, replaceChildren(...kids) { this.kids = kids; } });

test('fill skips null and false, keeps text and nodes, flattens one level', () => {
  const node = { tag: 'p' };
  const p = fill(fakeParent(), null, node, false, 'text', [null, 'a', [node]], 0);
  assert.deepEqual(p.kids, [node, 'text', 'a', [node], 0]);
});

test('fill with only null leaves the parent empty', () => {
  assert.deepEqual(fill(fakeParent(), null).kids, []);
});

test('Sort My Item fills its body with fill(), which drops null', async () => {
  const { readFileSync } = await import('node:fs');
  const src = readFileSync(new URL('../js/sort-my-item-screen.js', import.meta.url), 'utf8');
  assert.ok(!/replaceChildren\(/.test(src));
});
