// The top band (SPEC 16.4): a back button, a short title on one line, pills
// (score, points, streak) and, on game screens, a segmented progress bar with
// "Item 4 of 12". Used by every screen, so the look is built once. DOM only.
import { el } from './dom.js';

const BACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const TITLE_FLOOR_REM = 1.2;

/**
 * title: "Step · Level" (or a single name). tag: an optional small line under it.
 * back: { label, onClick } (an icon button with a name). pills: pill nodes.
 * progress: a segmentBar() (game screens only).
 * When the title does not fit at the floor size, only the step stays in the band; the level moves to the line under the
 * progress bar ("Toronto surprises · Item 1 of 12") or, without a bar, to a line under the title.
 */
export function band({ title, tag = null, back = null, pills = [], progress = null }) {
  const row = el('div', { class: 'band-row' },
    back ? el('button', { class: 'iconbtn', type: 'button', 'aria-label': back.label, onclick: back.onClick, html: BACK_ICON }) : null,
    el('h1', { class: 'band-title', tabindex: '-1', 'data-autofocus': true }, title),
    ...pills);
  const header = el('header', { class: back ? 'band has-back' : 'band' }, row, tag ? el('p', { class: 'band-tag' }, tag) : null, progress?.el ?? null);
  const ctx = { title, progress, header, row };
  CONTEXTS.set(row, ctx);
  // Measured once the layout and the fonts are in: the title shrinks, then splits, when the pills leave too little room.
  requestAnimationFrame(() => fitBandTitle(ctx));
  document.fonts?.ready?.then(() => fitBandTitle(ctx));
  return header;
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
  const { title, progress, header, row } = ctx;
  const t = row?.querySelector('.band-title');
  if (!t?.isConnected) return;
  const fits = () => t.scrollWidth <= t.clientWidth + 1;
  // Start from the full title at the base size each time (a resize may give more room).
  progress?.setPrefix?.(null);
  header?.querySelector('.band-sub')?.remove();
  t.textContent = title;
  t.style.fontSize = '';
  if (!fits()) shrinkToFloor(t);
  const parts = splitTitle(title);
  if (!fits() && parts) {
    t.textContent = parts.step;
    t.style.fontSize = '';
    if (!fits()) shrinkToFloor(t);
    if (progress?.setPrefix) progress.setPrefix(parts.level);
    else header?.insertBefore(el('p', { class: 'band-sub' }, parts.level), row.nextSibling);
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
