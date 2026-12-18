// The top band (SPEC 16.4): a back button, a short title on one line, pills
// (score, points, streak) and, on game screens, a segmented progress bar with
// "Item 4 of 12". Used by every screen, so the look is built once. DOM only.
import { el } from './dom.js';

const BACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CLOSE_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round"/></svg>';
const TITLE_FLOOR_REM = 1.2;

// Embed mode (SPEC 16.5): every band ends with ✕, which hands Sortify back to the host. Set once at boot; null = no ✕.
let closeAction = null;
export function setCloseAction(fn) {
  closeAction = typeof fn === 'function' ? fn : null;
}

/**
 * The band (SPEC 16.4): one row, the same height on every screen. It holds only the back arrow, the title and the
 * pills (score, points, streak), or a Skip, and in embed mode ✕ close at the end. Descriptions and progress are not in the band: they go on the page
 * (pageLede) or in the row under it (bandUnder).
 * title: "Step · Level". back: { label, onClick } (an icon button with a name). pills: pill nodes.
 * onSplit(levelText | null): when the title is too long even at its floor size, the level moves to the row under the
 * band (the game's progress row) and the title keeps only the step; null when the full title fits.
 */
export function band({ title, back = null, pills = [], onSplit = null }) {
  const row = el('div', { class: 'band-row' },
    back ? el('button', { class: 'iconbtn', type: 'button', 'aria-label': back.label, onclick: back.onClick, html: BACK_ICON }) : null,
    el('h1', { class: 'band-title', tabindex: '-1', 'data-autofocus': true }, title),
    ...pills,
    closeAction ? el('button', { class: 'iconbtn band-close', type: 'button', 'aria-label': 'Close Sortify', onclick: closeAction, html: CLOSE_ICON }) : null);
  const header = el('header', { class: back ? 'band has-back' : 'band' }, row);
  const ctx = { title, onSplit, header, row };
  CONTEXTS.set(row, ctx);
  // Measured once the layout and the fonts are in: the title shrinks, then splits, when the pills leave too little room.
  requestAnimationFrame(() => fitBandTitle(ctx));
  document.fonts?.ready?.then(() => fitBandTitle(ctx));
  return header;
}

/** A line of muted text on the page, just under the band (a description, a count). */
export function pageLede(text) {
  return el('p', { class: 'page-lede' }, text);
}

/** The row under the band (the game's progress bar, the book's bar): on the gutter, not in the band. */
export function bandUnder(...children) {
  return el('div', { class: 'band-under' }, ...children);
}

/** Refits the band's title (after the pills change width, e.g. the score). */
export function refitBand(header) {
  header?.querySelector?.('.band-row') && fitBandTitleRow(header.querySelector('.band-row'));
}

/** Splits "Step · Level" into its two parts (a title with no " · " has no level). */
function splitTitle(title) {
  const at = title.indexOf(' · ');
  return at < 0 ? null : { step: title.slice(0, at), level: title.slice(at + 3) };
}

/** The title on one line: its font shrinks to the floor (1.2 rem); past that, the level moves out of the title. */
export function fitBandTitle(ctx) {
  const { title, onSplit, row } = ctx;
  const t = row?.querySelector('.band-title');
  if (!t?.isConnected) return;
  const fits = () => t.scrollWidth <= t.clientWidth + 1;
  // Start from the full title at the base size each time (a resize may give more room).
  onSplit?.(null);
  t.textContent = title;
  t.style.fontSize = '';
  if (!fits()) shrinkToFloor(t);
  const parts = splitTitle(title);
  if (!fits() && parts) {
    t.textContent = parts.step;
    t.style.fontSize = '';
    if (!fits()) shrinkToFloor(t);
    onSplit?.(parts.level);
  }
  if (!window.__fitBandTitle) {
    window.__fitBandTitle = true;
    window.addEventListener('resize', () => document.querySelectorAll('.band-row').forEach((r) => fitBandTitleRow(r)));
  }
}

function shrinkToFloor(t) {
  const base = parseFloat(getComputedStyle(t).fontSize);
  const floor = TITLE_FLOOR_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
  let size = base;
  for (let i = 0; i < 12 && size > floor && t.scrollWidth > t.clientWidth + 1; i++) {
    size = Math.max(floor, size * (t.clientWidth / t.scrollWidth) * 0.98);
    t.style.fontSize = `${size}px`;
  }
}

// Resize: the title's text is the step (or the full title) by now; the context is kept on the row.
const CONTEXTS = new WeakMap();
function fitBandTitleRow(row) {
  const ctx = CONTEXTS.get(row);
  if (ctx) fitBandTitle(ctx);
}

/** The segmented bar: one segment per item. Done = gold, the current item = white, the rest = translucent. */
export function segmentBar(total) {
  const segs = Array.from({ length: total }, () => el('i'));
  const label = el('span', {}, '');
  const node = el('div', { class: 'seg-wrap' },
    el('div', { class: 'seg', 'aria-hidden': 'true' }, ...segs),
    el('div', { class: 'seg-label' }, label));
  let index = 0;
  let prefix = null;
  const show = () => {
    const item = `Item ${index + 1} of ${total}`;
    label.textContent = prefix ? `${prefix} · ${item}` : item;
  };
  return {
    el: node,
    /** index: the current item (0-based); answered is how many are done. */
    mark(i) {
      index = i;
      segs.forEach((s, k) => {
        s.className = k < i ? 'done' : k === i ? 'now' : '';
      });
      show();
    },
    /** The level name in front of "Item n of m" (null: none). */
    setPrefix(text) {
      prefix = text;
      show();
    },
  };
}
