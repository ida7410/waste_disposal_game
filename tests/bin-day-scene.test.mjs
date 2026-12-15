// Bin Day scene: the state line comes from the item's own state, item slots follow their class and measured drawing,
// and the next-step line.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createItemState, pendingSteps } from '../js/state.js';
import { stateChips, nextStepText } from '../js/text.js';
import { itemLayout, SINK_HEIGHT_UNITS, SLOT_WIDTH } from '../js/art/prep-art.js';
import { ITEM_BOUNDS } from '../js/art/item-bounds.js';

const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8')).items;
const byId = (id) => items.find((i) => i.id === id);
const SHARE = { small: 0.45, medium: 0.75, large: 0.9 };

test('chicken bones never show "Has liquid": their state line is empty', () => {
  assert.deepEqual(stateChips(createItemState(byId('chicken-bones'))), []);
});

test("the state line is the current item's own state (a bottle with liquid says so)", () => {
  assert.ok(stateChips(createItemState(byId('water-bottle'))).includes('Has liquid'));
  assert.ok(!stateChips(createItemState(byId('chicken-bones'))).includes('Has liquid'));
});

test('every item in items.json has a measured drawing', () => {
  for (const item of items) assert.ok(ITEM_BOUNDS[item.id], `no measured bounds for ${item.id}`);
});

test('the visible height is the class share of the sink, unless the width caps it', () => {
  const cases = { 'chicken-bones': 'small', 'water-bottle': 'medium', paint: 'large' };
  for (const [id, cls] of Object.entries(cases)) {
    const lay = itemLayout(id);
    const share = SHARE[cls] * SINK_HEIGHT_UNITS;
    assert.ok(lay.visibleHeight <= share + 1e-9, `${id} is no taller than its class`);
    const fillsHeight = Math.abs(lay.visibleHeight - share) < 1e-9;
    const capsWidth = Math.abs(lay.halfWidth * 2 - SLOT_WIDTH) < 1e-9;
    assert.ok(fillsHeight || capsWidth, `${id} fills its height or its width`);
  }
});

test('no drawing is wider than the slot, and a thin needle ends up smaller than its class', () => {
  for (const item of items) assert.ok(itemLayout(item.id).halfWidth * 2 <= SLOT_WIDTH + 1e-9, item.id);
  assert.ok(itemLayout('needle').visibleHeight < SHARE.medium * SINK_HEIGHT_UNITS);
});

test("an item's slot depends on the item only: the largest state (lid on) is in its bounds", () => {
  // The bottle's lid-on cap rises above its lid-off top, so the measured bounds reach higher than the body.
  assert.ok(ITEM_BOUNDS['water-bottle'].y < 21);
});

test('the next-step line is short and the same for every item (round 21)', () => {
  const can = byId('pop-can');
  assert.equal(nextStepText(pendingSteps(can, createItemState(can))), 'Empty the item.');
  assert.equal(nextStepText(['scrape']), 'Empty the item.');
  assert.equal(nextStepText(['lid']), 'Put the lid on.');
  assert.equal(nextStepText([]), 'Ready: put it in a bin.');
});
