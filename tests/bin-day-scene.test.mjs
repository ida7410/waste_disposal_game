// Bin Day scene: the state line comes from the item's own state, item slots follow their class and measured drawing,
// and the hint before the sink is the target copy.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createItemState, pendingSteps } from '../js/state.js';
import { stateChips, nextStepText } from '../js/text.js';
import { itemLayout, ITEM_BOX } from '../js/art/prep-art.js';
import { ITEM_BOUNDS } from '../js/art/item-bounds.js';

const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8')).items;
const byId = (id) => items.find((i) => i.id === id);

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

test('every item fits the same square box: its longer side is the box (ui-fixes-4)', () => {
  for (const item of items) {
    const lay = itemLayout(item.id);
    const w = lay.halfWidth * 2;
    const h = lay.visibleHeight;
    assert.ok(w <= ITEM_BOX + 1e-9 && h <= ITEM_BOX + 1e-9, `${item.id} fits the box`);
    assert.ok(Math.abs(Math.max(w, h) - ITEM_BOX) < 1e-9, `${item.id} fills the box on its longer side`);
  }
  // The can is as tall as the toy is wide (the sizes Ida saw vary in round 19).
  assert.ok(Math.abs(itemLayout('pop-can').visibleHeight - itemLayout('plastic-toy').halfWidth * 2) < 1e-9);
});

test("an item's slot depends on the item only: the largest state (lid on) is in its bounds", () => {
  // The bottle's lid-on cap rises above its lid-off top, so the measured bounds reach higher than the body.
  assert.ok(ITEM_BOUNDS['water-bottle'].y < 21);
});

test('the hint before the sink is the target copy', () => {
  const bottle = byId('water-bottle');
  assert.equal(nextStepText(pendingSteps(bottle, createItemState(bottle))), 'Next: drag it over the sink, or tap Pour out.');
});
