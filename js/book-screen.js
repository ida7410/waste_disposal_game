// The sorting book (SPEC.md 17.7): one section per bin. Hidden items show only a "?";
// seen items show the picture, name, bin, reason and their marks. Player text is textContent only.
import { el, mount } from './dom.js';
import { itemView, masteredCount, MARKS_TO_MASTER } from './book.js';
import { createItemState } from './state.js';
import { drawPrepItem } from './art/prep-art.js';
import { band } from './band.js';

/**
 * items: data.items; bins: data.bins; book: the merged book; highlight: item ids to show
 * (from the summary). Hidden tiles have no name, picture or reason.
 */
export function renderBook(root, { items, bins, book, highlight = [], onBack }) {
  const total = items.length;
  const mastered = masteredCount(book, items);

  let sheet = null;
  // A seen tile opens its reason in a sheet (SPEC 17.7, U3b review); the tile itself shows the picture, name, marks and "Try again".
  const openSheet = (item) => {
    sheet?.remove();
    sheet = el('div', { class: 'book-sheet', role: 'dialog', 'aria-label': item.name },
      el('div', { class: 'book-sheet-art', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
      el('p', { class: 'book-sheet-name' }, item.name),
      el('p', { class: 'book-sheet-bin' }, bins.find((b) => b.id === item.bin)?.label ?? item.bin),
      el('p', { class: 'book-sheet-reason' }, item.reason),
      el('button', { class: 'btn', type: 'button', onclick: () => { sheet?.remove(); sheet = null; } }, 'Close'));
    root.append(sheet);
    sheet.querySelector('button')?.focus({ preventScroll: true });
  };
  const sections = bins.map((bin) => {
    const list = items.filter((it) => it.bin === bin.id);
    if (list.length === 0) return null;
    const binMastered = list.filter((it) => itemView(book, it.id).mastered).length;
    // The bin header: its colour square, the name, and "9 of 14 mastered" (U3 polish).
    return el('section', { class: 'book-bin', 'aria-label': bin.label },
      el('h2', { class: 'binhead', style: { '--bin': bin.color ?? '#5f6b7a' } },
        el('i', { 'aria-hidden': 'true' }),
        el('span', {}, bin.label),
        el('span', { class: 'binhead-count' }, `${binMastered} of ${list.length} mastered`)),
      el('ul', { class: 'book-grid', role: 'list' }, list.map((it) => tile(it, itemView(book, it.id), highlight.includes(it.id), openSheet))));
  });

  const percent = total ? Math.round((100 * mastered) / total) : 0;
  // The gold bar sits inside the band, under the count (U3 polish).
  const bar = el('div', { class: 'book-bar', 'aria-hidden': 'true' }, el('b', { style: { width: `${percent}%` } }));
  mount(root, el('div', { class: 'screen menu book-screen' },
    band({ title: 'Sorting book', tag: `${mastered} of ${total} mastered`, back: { label: 'Back to home', onClick: onBack }, progress: { el: bar } }),
    mastered === total && total > 0
      ? el('p', { class: 'book-complete' }, 'Sorting book complete: every item mastered.')
      : null,
    ...sections));

  root.querySelector('.is-highlight')?.scrollIntoView?.({ block: 'center' });
}

function tile(item, v, highlighted, onOpen) {
  if (!v.seen) {
    return el('li', { class: 'book-tile is-hidden', 'aria-label': 'Not seen yet' },
      el('span', { class: 'book-q', 'aria-hidden': 'true' }, '?'));
  }
  const dots = Array.from({ length: MARKS_TO_MASTER }, (_, i) =>
    el('span', { class: `book-dot${i < v.marks ? ' is-earned' : ''}`, 'aria-hidden': 'true' }));
  const classes = ['book-tile', highlighted ? 'is-highlight' : '', v.mastered ? 'is-mastered' : ''].filter(Boolean).join(' ');
  return el('li', { class: classes },
    el('button', { class: 'book-open', type: 'button', onclick: () => onOpen(item), 'aria-label': `${item.name}: ${v.marks} of ${MARKS_TO_MASTER} marks` },
      el('span', { class: 'book-art', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
      el('span', { class: 'book-name' }, item.name),
      el('span', { class: 'book-marks', 'aria-hidden': 'true' }, dots),
      v.tryAgain ? el('span', { class: 'book-try' }, 'Try again') : null));
}
