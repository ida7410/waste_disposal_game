// The sorting book (SPEC.md 17.7): one section per bin. Hidden items show only a "?";
// seen items show the picture, name and marks; a tap opens the item sheet (proposals-3.html, frame 3).
// Player text is textContent only.
import { el, mount } from './dom.js';
import { itemView, masteredCount, MARKS_TO_MASTER } from './book.js';
import { createItemState } from './state.js';
import { drawPrepItem } from './art/prep-art.js';
import { binIconSvg, BIN_FALLBACK_COLOR } from './art/bins.js';
import { band, bandUnder } from './band.js';
import { routeBlock } from './where-screen.js';


/**
 * items: data.items; bins: data.bins; book: the merged book; highlight: item ids to show
 * (from the summary). Hidden tiles have no name, picture or reason. flow: createFlow(data), for each sheet's route;
 * onWhere opens What Goes Where (17.7a).
 */
export function renderBook(root, { items, bins, book, flow = null, highlight = [], onBack, onWhere = null }) {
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
  // was wrong, the reason, and the item's route through the questions (17.7a). No Close button: the ✕, a tap outside or Esc closes it. Focus moves into it and back.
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
        // No visible close button: a tap outside, a swipe down and Esc close the sheet. The visually hidden Close is the
        // first control, so keyboard and screen-reader users reach it first.
        el('button', { class: 'sr-only book-close', type: 'button', onclick: closeSheet }, 'Close'),
        el('div', { class: 'book-grab', 'aria-hidden': 'true' }),
        el('div', { class: 'book-sheet-hero', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
        el('div', { class: 'book-sheet-name-row' },
          el('h3', { class: 'book-sheet-name' }, item.name),
          bin ? binChip(bin) : null),
        status,
        el('div', { class: 'book-sheet-why' },
          el('b', {}, 'Why'),
          el('p', {}, item.reason)),
        flow ? routeBlock(flow, item, bin ? binChip(bin) : null) : null));
    root.append(sheet);
    document.addEventListener('keydown', onKey, true);
    attachSwipeDown(sheet.querySelector('.book-sheet'), closeSheet);
    sheet.querySelector('.book-close')?.focus({ preventScroll: true });
  };
  const sections = bins.map((bin) => {
    const list = items.filter((it) => it.bin === bin.id);
    if (list.length === 0) return null;
    const binMastered = list.filter((it) => itemView(book, it.id).mastered).length;
    // The bin header: its colour square, the name, and "9 of 14 mastered".
    return el('section', { class: 'book-bin', 'aria-label': bin.label },
      el('h2', { class: 'binhead', style: { '--bin': bin.color ?? BIN_FALLBACK_COLOR } },
        el('i', { 'aria-hidden': 'true' }),
        el('span', {}, bin.label),
        el('span', { class: 'binhead-count' }, `${binMastered} of ${list.length} mastered`)),
      el('ul', { class: 'book-grid', role: 'list' }, list.map((it) => tile(it, itemView(book, it.id), highlight.includes(it.id), openSheet))));
  });

  const percent = total ? Math.round((100 * mastered) / total) : 0;
  // The count and the gold bar sit in the row under the band (SPEC 16.4).
  const bar = el('div', { class: 'book-bar', 'aria-hidden': 'true' }, el('b', { style: { width: `${percent}%` } }));
  requestAnimationFrame(() => fitBookNames(root));
  document.fonts?.ready?.then(() => fitBookNames(root));
  mount(root, el('div', { class: 'screen menu book-screen' },
    band({ title: 'Sorting Book', back: { label: 'Back', onClick: onBack } }),
    bandUnder(el('p', { class: 'band-count' }, `${mastered} of ${total} mastered`), bar),
    onWhere ? el('button', { class: 'btn btn-outline book-where', type: 'button', onclick: onWhere }, 'What Goes Where') : null,
    mastered === total && total > 0
      ? el('p', { class: 'book-complete' }, 'Sorting book complete: every item mastered.')
      : null,
    ...sections));

  root.querySelector('.is-highlight')?.scrollIntoView?.({ block: 'center' });
}

/** A swipe down of more than 60 px on the sheet closes it (pointer events: touch, pen and mouse share one path). */
function attachSwipeDown(node, close) {
  let startY = null;
  node.addEventListener('pointerdown', (e) => {
    if (e.target.closest('button, a')) return;
    startY = e.clientY;
    node.setPointerCapture?.(e.pointerId);
  });
  node.addEventListener('pointermove', (e) => {
    if (startY !== null) node.style.transform = `translateY(${Math.max(0, e.clientY - startY)}px)`;
  });
  const end = (e) => {
    if (startY === null) return;
    const dy = e.clientY - startY;
    startY = null;
    node.style.transform = '';
    if (dy > 60) close();
  };
  node.addEventListener('pointerup', end);
  node.addEventListener('pointercancel', () => { startY = null; node.style.transform = ''; });
}

// Tile names: two full lines, the text made smaller when it needs to (never a clipped line). The floor is 12.8 px.
const NAME_FLOOR_REM = 0.8;
export function fitBookNames(root) {
  for (const name of root.querySelectorAll('.book-name')) {
    name.style.fontSize = '';
    if (name.scrollHeight <= name.clientHeight + 1) continue;
    const base = parseFloat(getComputedStyle(name).fontSize);
    const floor = NAME_FLOOR_REM * parseFloat(getComputedStyle(document.documentElement).fontSize);
    let size = base;
    for (let i = 0; i < 14 && size > floor && name.scrollHeight > name.clientHeight + 1; i++) {
      size = Math.max(floor, size - 0.5);
      name.style.fontSize = `${size}px`;
    }
  }
}

function dots(marks) {
  return Array.from({ length: MARKS_TO_MASTER }, (_, i) =>
    el('span', { class: `book-dot${i < marks ? ' is-earned' : ''}` }));
}

/** The bin as a coloured chip: its icon in a white disc, then its name (the book sheet's chip; Sort My Item uses it too). */
export function binChip(bin) {
  return el('span', { class: 'binchip', style: { '--c': bin.color ?? BIN_FALLBACK_COLOR } },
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
  // "Try Again" is a small tag inside the tile (SPEC 17.7): a row of its own, so it never overlaps the picture.
  return el('li', { class: classes },
    el('button', { class: 'book-open', type: 'button', onclick: (e) => onOpen(item, v, e.currentTarget), 'aria-label': `${item.name}: ${v.marks} of ${MARKS_TO_MASTER} marks${v.tryAgain ? ', Try Again' : ''}` },
      el('span', { class: 'book-art', 'aria-hidden': 'true', html: drawPrepItem(item, createItemState(item)).svg }),
      el('span', { class: 'book-name' }, item.name),
      el('span', { class: 'book-marks', 'aria-hidden': 'true' }, dots(v.marks)),
      el('span', { class: 'book-try-tag', 'aria-hidden': 'true' }, v.tryAgain ? 'Try Again' : '')));
}
