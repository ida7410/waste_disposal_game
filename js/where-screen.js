// What Goes Where (SPEC.md 17.7a): each bin, the rules that send things there and game items as examples, opened from
// the Sorting Book. Also the route block on the book's item sheet ("How You Get There"). DOM. All text is data, set as
// text; the drawings come from js/art.
import { el, mount } from './dom.js';
import { whereGoes, routeLines } from './where.js';
import { createItemState } from './state.js';
import { drawPrepItem } from './art/prep-art.js';
import { BIN_FALLBACK_COLOR } from './art/bins.js';
import { band, pageLede } from './band.js';

/** data: the game data; flow: createFlow(data); onBack: back to the book. */
export function renderWhere(root, { data, flow, onBack }) {
  const sections = whereGoes(data, flow).map(({ bin, rules }) =>
    el('section', { class: 'where-bin', 'aria-label': bin.label, style: { '--bin': bin.color ?? BIN_FALLBACK_COLOR } },
      el('h2', { class: 'binhead' },
        el('i', { 'aria-hidden': 'true' }),
        el('span', {}, bin.label)),
      el('ul', { class: 'where-rules', role: 'list' }, rules.map(ruleCard))));
  mount(root, el('div', { class: 'screen menu where-screen' },
    band({ title: 'What Goes Where', back: { label: 'Back', onClick: onBack } }),
    pageLede('What goes in each bin, with items from the game.'),
    ...sections));
}

// One rule: the sentence, the leaf's note if it has one, then up to three items drawn small with their names.
function ruleCard({ rule, note, examples }) {
  return el('li', { class: 'where-rule' },
    el('p', { class: 'where-text' }, rule),
    note ? el('p', { class: 'where-note' }, note) : null,
    examples.length
      ? el('ul', { class: 'where-examples', role: 'list', 'aria-label': 'Examples' }, examples.map((it) =>
        el('li', { class: 'where-example' },
          el('span', { class: 'where-art', 'aria-hidden': 'true', html: drawPrepItem(it, createItemState(it)).svg }),
          el('span', { class: 'where-name' }, it.name))))
      : null);
}

/**
 * "How You Get There" on an item's sheet: the questions the item is asked, top to bottom, each with Yes and No and
 * its answer lit, then the bin it ends in. binChip: the sheet's own bin chip for the last row.
 */
export function routeBlock(flow, item, binChip) {
  const lines = routeLines(flow, item);
  if (lines.length === 0) return null;
  return el('div', { class: 'book-route' },
    el('b', {}, 'How You Get There'),
    el('ol', { class: 'route-list' },
      lines.map(({ question, answer }) =>
        el('li', { class: 'route-step' },
          el('span', { class: 'route-q' }, question),
          el('span', { class: 'route-answers', 'aria-label': `Answer: ${answer === 'yes' ? 'Yes' : 'No'}` },
            answerChip('Yes', answer === 'yes'),
            answerChip('No', answer === 'no')))),
      binChip ? el('li', { class: 'route-step route-end' }, binChip) : null));
}

function answerChip(label, lit) {
  return el('span', { class: lit ? 'route-a is-lit' : 'route-a', 'aria-hidden': 'true' }, label);
}
