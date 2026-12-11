// The sorting book (SPEC.md 17.7): one section per bin. Hidden items show only a "?";
// seen items show the picture, name and marks; a tap opens the item sheet (proposals-3.html, frame 3).
// Player text is textContent only.
import { el, mount } from './dom.js';
import { itemView, masteredCount, MARKS_TO_MASTER } from './book.js';
import { createItemState } from './state.js';
import { drawPrepItem } from './art/prep-art.js';
import { binIconSvg } from './art/bins.js';
import { band } from './band.js';

const CLOSE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round"/></svg>';

/**
 * items: data.items; bins: data.bins; book: the merged book; highlight: item ids to show
 * (from the summary). Hidden tiles have no name, picture or reason.
 */
export function renderBook(root, { items, bins, book, highlight = [], onBack }) {
  const total = items.length;
  const mastered = masteredCount(book, items);

  let sheet = null;
  let returnTo = null;
  const closeSheet = () => {
    if (!sheet) return;
    sheet.remove();
    sheet = null;
    document.removeEventListener('keydown', onKey, true);
    returnTo?.focus?.({ preventScroll: true });
    returnTo = null;
  };
  // Esc closes the sheet (focus is inside it while it is open).
  const onKey = (e) => {
    if (e.key === 'Escape') closeSheet();
  };
  // A seen tile opens the item sheet: the bin chip sits after the name, the marks and a Try Again tag when the last answer
  // was wrong, and the reason. No Close button: the ✕, a tap outside or Esc closes it. Focus moves into it and back.
  const openSheet = (item, v, trigger) => {
    closeSheet();
    returnTo = trigger;
    const bin = bins.find((b) => b.id === item.bin);
    const status = el('p', { class: 'book-sheet-status' },
      el('span', { class: 'book-dots', 'aria-hidden': 'true' }, dots(v.marks)),
      `${v.marks} of ${MARKS_TO_MASTER} marks`,
      v.tryAgain ? el('span', { class: 'book-try' }, 'Try Again') : null);
    sheet = el('div', { class: 'book-sheet-wrap' },
      el('div', { class: 'book-dim', 'aria-hidden': 'true', onclick: closeSheet }),
      el('div', { class: 'book-sheet', role: 'dialog', 'aria-modal': 'true', 'aria-label': item.name },
        el('div', { class: 'book-grab', 'aria-hidden': 'true' }),
        el('button', { class: 'book-sheet-x', type: 'button', 'aria-label': 'Close', onclick: closeSheet, html: CLOSE_SVG }),
        el('div', { class: 'book-sheet-hero', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
        el('div', { class: 'book-sheet-name-row' },
          el('h3', { class: 'book-sheet-name' }, item.name),
          bin ? binChip(bin) : null),
        status,
        el('div', { class: 'book-sheet-why' },
          el('b', {}, 'Why'),
          el('p', {}, item.reason))));
    root.append(sheet);
    document.addEventListener('keydown', onKey, true);
    sheet.querySelector('.book-sheet-x')?.focus({ preventScroll: true });
  };
  const sections = bins.map((bin) => {
    const list = items.filter((it) => it.bin === bin.id);
    if (list.length === 0) return null;
    const binMastered = list.filter((it) => itemView(book, it.id).mastered).length;
    // The bin header: its colour square, the name, and "9 of 14 mastered".
    return el('section', { class: 'book-bin', 'aria-label': bin.label },
      el('h2', { class: 'binhead', style: { '--bin': bin.color ?? '#5f6b7a' } },
        el('i', { 'aria-hidden': 'true' }),
        el('span', {}, bin.label),
        el('span', { class: 'binhead-count' }, `${binMastered} of ${list.length} mastered`)),
      el('ul', { class: 'book-grid', role: 'list' }, list.map((it) => tile(it, itemView(book, it.id), highlight.includes(it.id), openSheet))));
  });

  const percent = total ? Math.round((100 * mastered) / total) : 0;
  // The gold bar sits inside the band, under the count.
  const bar = el('div', { class: 'book-bar', 'aria-hidden': 'true' }, el('b', { style: { width: `${percent}%` } }));
  mount(root, el('div', { class: 'screen menu book-screen' },
    band({ title: 'Sorting Book', tag: `${mastered} of ${total} mastered`, back: { label: 'Back to Home', onClick: onBack }, progress: { el: bar } }),
    mastered === total && total > 0
      ? el('p', { class: 'book-complete' }, 'Sorting book complete: every item mastered.')
      : null,
    ...sections));

  root.querySelector('.is-highlight')?.scrollIntoView?.({ block: 'center' });
}

function dots(marks) {
  return Array.from({ length: MARKS_TO_MASTER }, (_, i) =>
    el('span', { class: `book-dot${i < marks ? ' is-earned' : ''}` }));
}

/** The bin as a coloured chip: its icon in a white disc, then its name (the same chip as the bin's on the sheet). */
function binChip(bin) {
  return el('span', { class: 'binchip', style: { '--c': bin.color ?? '#5f6b7a' } },
    el('span', { class: 'binchip-icon', 'aria-hidden': 'true', html: binIconSvg(bin.id) }),
    el('span', {}, bin.label));
}

// Every tile has the same parts in the same places: a fixed picture area, a name area two lines tall, and the marks
// at the bottom. A hidden tile has the same size, with a "?" in the picture area.
function tile(item, v, highlighted, onOpen) {
  if (!v.seen) {
    return el('li', { class: 'book-tile is-hidden', 'aria-label': 'Not seen yet' },
      el('span', { class: 'book-art book-q', 'aria-hidden': 'true' }, '?'),
      el('span', { class: 'book-name', 'aria-hidden': 'true' }, ''),
      el('span', { class: 'book-marks', 'aria-hidden': 'true' }));
  }
  const classes = ['book-tile', highlighted ? 'is-highlight' : '', v.mastered ? 'is-mastered' : ''].filter(Boolean).join(' ');
  return el('li', { class: classes },
    el('button', { class: 'book-open', type: 'button', onclick: (e) => onOpen(item, v, e.currentTarget), 'aria-label': `${item.name}: ${v.marks} of ${MARKS_TO_MASTER} marks` },
      el('span', { class: 'book-art', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
      el('span', { class: 'book-name' }, item.name),
      el('span', { class: 'book-marks', 'aria-hidden': 'true' }, dots(v.marks))));
}
