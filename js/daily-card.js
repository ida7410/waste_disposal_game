// The Item of the Day card (SPEC.md 16.6, E1): `?embed=1&entry=daily`. A small card a host shows on its home screen:
// today's item 1, three bins, one tap, then the result and the way on to Today's Sort. It fits 320 × 200. DOM only:
// js/main.js decides what the card shows and what an answer does.
import { el, mount, announce } from './dom.js';
import { binButton, binRow, markBins, binChip } from './modes/bin-buttons.js';
import { drawWithLabelShowing } from './art/prep-art.js';
import { resultTitle } from './text.js';

const KICKER = 'Item of the Day';

/**
 * view, one of:
 *   { kind: 'ask', item, choices, onChoose(binId, ms) }  onChoose returns { correct, correctBin, reason, left }
 *   { kind: 'answered', item, correct, correctBin, reason, left }
 *   { kind: 'done', line }
 * binOf(id): the bin from data.bins. onKeepGoing(): opens Today's Sort in the full game. onPlayMore(): the full game.
 */
export function renderDailyCard(root, { view, binOf, onKeepGoing, onPlayMore }) {
  if (view.kind === 'done') {
    mount(root, el('section', { class: 'daily-card is-done', 'aria-label': KICKER },
      el('div', { class: 'dc-text' },
        el('p', { class: 'dc-kicker' }, KICKER),
        el('h1', { class: 'dc-name', tabindex: '-1', 'data-autofocus': true }, 'Done for Today'),
        el('p', { class: 'dc-line' }, view.line)),
      el('button', { class: 'btn btn-primary dc-action', type: 'button', onclick: onPlayMore }, 'Play More')));
    return;
  }

  const { item } = view;
  const line = el('div', { class: 'dc-line' });
  const top = el('div', { class: 'dc-top' },
    el('div', { class: 'dc-art', 'aria-hidden': 'true', html: drawWithLabelShowing(item) }),
    el('div', { class: 'dc-text' },
      el('p', { class: 'dc-kicker' }, KICKER),
      el('h1', { class: 'dc-name item-name', tabindex: '-1', 'data-autofocus': true }, item.name),
      line));
  const card = el('section', { class: 'daily-card', 'aria-label': KICKER }, top);

  // After an answer (here, or earlier in the full game): the result on the item's row, the reason, then Keep Going.
  const showResult = ({ correct, correctBin, reason, left }) => {
    line.replaceChildren(el('span', { class: 'dc-result' }, resultTitle(null, correct)), binChip(binOf(correctBin) ?? { id: correctBin, label: correctBin }));
    card.classList.add(correct ? 'is-good' : 'is-try');
    const action = left > 0
      ? el('button', { class: 'btn btn-primary dc-action', type: 'button', onclick: onKeepGoing }, `Keep Going: ${left} More`)
      : el('button', { class: 'btn btn-primary dc-action', type: 'button', onclick: onPlayMore }, 'Play More');
    card.querySelector('.bins')?.remove();
    card.append(el('p', { class: 'dc-reason' }, reason), action);
    announce(`${resultTitle(null, correct)} ${binOf(correctBin)?.label ?? ''}. ${reason}`);
  };

  if (view.kind === 'answered') {
    mount(root, card);
    showResult(view);
    return;
  }

  line.textContent = 'Which bin does it go in?';
  const shownAt = performance.now();
  let answered = false;
  const buttons = view.choices.map((b) => binButton(b, {
    onclick: () => {
      if (answered) return;
      answered = true;
      const out = view.onChoose(b.id, Math.round(performance.now() - shownAt));
      markBins(buttons, out.correctBin, b.id);
      showResult(out);
    },
  }));
  card.append(binRow(buttons));
  mount(root, card);
}
