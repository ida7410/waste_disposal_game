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

  const sections = bins.map((bin) => {
    const list = items.filter((it) => it.bin === bin.id);
    if (list.length === 0) return null;
    return el('section', { class: 'book-bin', 'aria-label': bin.label },
      el('h2', { class: 'book-bin-title' }, bin.label),
      el('ul', { class: 'book-grid', role: 'list' }, list.map((it) => tile(it, itemView(book, it.id), highlight.includes(it.id)))));
  });

  const percent = total ? Math.round((100 * mastered) / total) : 0;
  mount(root, el('div', { class: 'screen menu book-screen' },
    band({ title: 'Sorting book', tag: `${mastered} of ${total} mastered`, back: { label: 'Back to home', onClick: onBack } }),
    el('div', { class: 'book-bar', 'aria-hidden': 'true' }, el('b', { style: { width: `${percent}%` } })),
    mastered === total && total > 0
      ? el('p', { class: 'book-complete' }, 'Sorting book complete: every item mastered.')
      : null,
    ...sections));

  root.querySelector('.is-highlight')?.scrollIntoView?.({ block: 'center' });
}

function tile(item, v, highlighted) {
  if (!v.seen) {
    return el('li', { class: 'book-tile is-hidden', 'aria-label': 'Not seen yet' },
      el('span', { class: 'book-q', 'aria-hidden': 'true' }, '?'));
  }
  const dots = Array.from({ length: MARKS_TO_MASTER }, (_, i) =>
    el('span', { class: `book-dot${i < v.marks ? ' is-earned' : ''}`, 'aria-hidden': 'true' }));
  const classes = ['book-tile', highlighted ? 'is-highlight' : '', v.mastered ? 'is-mastered' : ''].filter(Boolean).join(' ');
  return el('li', { class: classes },
    el('span', { class: 'book-art', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
    el('span', { class: 'book-name' }, item.name),
    el('span', { class: 'book-reason' }, item.reason),
    el('span', { class: 'book-marks', 'aria-label': `${v.marks} of ${MARKS_TO_MASTER} marks` }, dots),
    v.mastered ? el('span', { class: 'book-badge' }, 'Mastered') : null,
    v.tryAgain ? el('span', { class: 'book-try' }, 'Try again') : null);
}
