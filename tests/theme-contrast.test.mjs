// Contrast of the colour pairs in css/theme.css (SPEC.md 11, 15.2): text needs 4.5:1.
// Reads the file itself, so the check can't drift from the tokens.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const css = readFileSync(new URL('../css/theme.css', import.meta.url), 'utf8');
const raw = Object.fromEntries([...css.matchAll(/--([\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));

// Resolves var(--x) aliases, then reads a #rrggbb or #rgb value.
// Names are written without the "color-" prefix in the tests (e.g. 'brand').
function value(name) {
  let v = raw[`color-${name}`];
  for (let i = 0; i < 5 && v?.startsWith('var(--'); i++) v = raw[v.slice(6, -1).replace(/^--/, '')];
  return v;
}
function rgb(name) {
  const hex = value(name);
  assert.ok(/^#[0-9a-f]{3}([0-9a-f]{3})?$/i.test(hex ?? ''), `${name} must be a hex colour, got "${hex}"`);
  const h = hex.slice(1);
  const full = h.length === 3 ? [...h].map((c) => c + c).join('') : h;
  return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16));
}
const lum = (c) => {
  const [r, g, b] = c.map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};
export function contrast(a, b) {
  const [hi, lo] = [lum(a), lum(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}

// [text token, background token, the ratio SPEC.md 15.2 documents, or null].
const PAIRS = [
  ['on-brand', 'brand', 6.2],
  ['on-band', 'band', 9.9],
  ['brand', 'bg', 5.8],
  ['on-brand', 'brand-dark', 8.7],
  ['brand', 'brand-soft', 5.3],
  ['muted', 'bg', 6.0],
  ['text', 'surface', 15.5],
  ['text', 'bg', null],
  ['muted', 'surface', null],
  ['text', 'brand-soft', null],
  ['text', 'sheet', null],
  // 16.3 game style (SPEC 16.3): the band, gold and the tile edges.
  ['on-band', 'band', 9.9],
  ['band-text-soft', 'band', 7.7],
  ['on-gold', 'gold', 8.3],
];

test('every text pair in theme.css reaches 4.5:1 (SPEC 11)', () => {
  for (const [fg, bg] of PAIRS) {
    const ratio = contrast(rgb(fg), rgb(bg));
    assert.ok(ratio >= 4.5, `${fg} on ${bg}: ${ratio.toFixed(2)}:1`);
  }
});

test('the ratios SPEC.md 15.2 documents match the tokens (within 0.1)', () => {
  for (const [fg, bg, documented] of PAIRS) {
    if (documented === null) continue;
    const ratio = contrast(rgb(fg), rgb(bg));
    assert.ok(Math.abs(ratio - documented) <= 0.1, `${fg} on ${bg}: ${ratio.toFixed(2)}:1, SPEC says ${documented}`);
  }
});

test('--color-accent is an alias of --color-brand, and the old accent text and soft tokens follow', () => {
  assert.deepEqual(rgb('accent'), rgb('brand'));
  assert.deepEqual(rgb('accent-text'), rgb('on-brand'));
  assert.deepEqual(rgb('accent-soft'), rgb('brand-soft'));
});

test('every bin button: white text reaches 4.5:1 on its colour (SPEC 16.3); Green Bin and Special drop-off were darkened in 0.3.2', () => {
  const items = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
  assert.equal(items.bins.find((b) => b.id === 'green').color, '#2A8035');
  assert.equal(items.bins.find((b) => b.id === 'special').color, '#A86400');
  const hex = (h) => { const x = h.slice(1); return [0, 2, 4].map((i) => parseInt(x.slice(i, i + 2), 16)); };
  for (const b of items.bins) {
    const ratio = contrast(hex('#ffffff'), hex(b.color));
    assert.ok(ratio >= 4.5, `${b.id} ${b.color}: ${ratio.toFixed(2)}:1`);
  }
});
