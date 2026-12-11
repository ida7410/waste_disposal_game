// The top band (SPEC 16.4): a back button, a short title that never truncates, pills
// (score, points, streak) and, on game screens, a segmented progress bar with
// "Item 4 of 12". Used by every screen, so the look is built once. DOM only.
import { el } from './dom.js';

const BACK_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';

/**
 * title: the short title (never truncated). tag: an optional small line under it.
 * back: { label, onClick } (an icon button with a name). pills: pill nodes.
 * progress: a segmentBar() (game screens only).
 */
export function band({ title, tag = null, back = null, pills = [], progress = null }) {
  const row = el('div', { class: 'band-row' },
    back ? el('button', { class: 'iconbtn', type: 'button', 'aria-label': back.label, onclick: back.onClick, html: BACK_ICON }) : null,
    el('h1', { class: 'band-title', tabindex: '-1', 'data-autofocus': true }, title),
    ...pills);
  // Measured once the layout and the fonts are in: the title shrinks (never wraps) when the pills leave too little room.
  requestAnimationFrame(() => fitBandTitle(row));
  document.fonts?.ready?.then(() => fitBandTitle(row));
  return el('header', { class: back ? 'band has-back' : 'band' }, row, tag ? el('p', { class: 'band-tag' }, tag) : null, progress?.el ?? null);
}

const TITLE_FLOOR_REM = 1.2;

/** The band title on one line: the font shrinks in steps down to a floor (1.2 rem); past that it ends in an ellipsis, never a second line. */
export function fitBandTitle(row) {
  const title = row?.querySelector('.band-title');
  if (!title?.isConnected) return;
  title.style.fontSize = '';
  if (title.scrollWidth <= title.clientWidth + 1) return;
  const base = parseFloat(getComputedStyle(title).fontSize);
  const floor = TITLE_FLOOR_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
  let size = base;
  for (let i = 0; i < 12 && size > floor && title.scrollWidth > title.clientWidth + 1; i++) {
    size = Math.max(floor, size * (title.clientWidth / title.scrollWidth) * 0.98);
    title.style.fontSize = `${size}px`;
  }
  if (!window.__fitBandTitle) {
    window.__fitBandTitle = true;
    window.addEventListener('resize', () => document.querySelectorAll('.band-row').forEach((r) => fitBandTitle(r)));
  }
}

/** The segmented bar: one segment per item. Done = gold, the current item = white, the rest = translucent. */
export function segmentBar(total) {
  const segs = Array.from({ length: total }, () => el('i'));
  const label = el('span', {}, '');
  const node = el('div', { class: 'seg-wrap' },
    el('div', { class: 'seg', 'aria-hidden': 'true' }, ...segs),
    el('div', { class: 'seg-label' }, label));
  return {
    el: node,
    /** index: the current item (0-based); answered is how many are done. */
    mark(index) {
      segs.forEach((s, i) => {
        s.className = i < index ? 'done' : i === index ? 'now' : '';
      });
      label.textContent = `Item ${index + 1} of ${total}`;
    },
  };
}
