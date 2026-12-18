// The Item of the Day card (SPEC.md 16.6, E1/E2): `?embed=1&entry=daily`. A small card a host shows on its home screen
// or over its app: today's next item, three bins, one tap, the result, then the next item, until Today's Sort is done
// and the card shows the day's marks, score and points. It fits 320 × 200. DOM only: js/main.js decides what the card
// shows and what an answer does.
import { el, mount, announce } from './dom.js';
import { binButton, binRow, markBins, binChip } from './modes/bin-buttons.js';
import { drawWithLabelShowing } from './art/prep-art.js';
import { resultTitle } from './text.js';
import { marksRow, dailyLinesBox } from './screens.js';

const KICKER = 'Item of the Day';

/**
 * view, one of:
 *   { kind: 'ask', item, n, of, choices, onChoose(binId, ms) }  onChoose returns { correct, correctBin, reason, left }
 *   { kind: 'done', result, wait, lines }  result: { correct, total, score, marks } or null; lines: the server's lines follow
 * binOf(id): the bin from data.bins. onNext(): the next item (or the day's result). onPlayMore(): the full game.
 */
export function renderDailyCard(root, { view, binOf, onNext, onPlayMore }) {
  if (view.kind === 'done') {
    const r = view.result;
    mount(root, el('section', { class: 'daily-card is-done', 'aria-label': "Today's Sort" },
      r?.marks?.length ? marksRow(r.marks) : null,
      el('div', { class: 'dc-text' },
        el('h1', { class: 'dc-name', tabindex: '-1', 'data-autofocus': true }, 'Done for Today'),
        el('p', { class: 'dc-line' }, r ? `${r.correct} of ${r.total} right · Score ${r.score} · ${view.wait}` : view.wait)),
      // The points, streak and rank from the server, when the day was finished on this card just now (showDailyLines).
      view.lines ? dailyLinesBox() : null,
      el('button', { class: 'btn btn-primary dc-action', type: 'button', onclick: onPlayMore }, 'Play More')));
    return;
  }

  const { item, n, of } = view;
  const kicker = n === 1 ? KICKER : `Today's Sort · Item ${n} of ${of}`;
  const line = el('div', { class: 'dc-line' }, 'Which bin does it go in?');
  const card = el('section', { class: 'daily-card', 'aria-label': kicker },
    el('div', { class: 'dc-top' },
      el('div', { class: 'dc-art', 'aria-hidden': 'true', html: drawWithLabelShowing(item) }),
      el('div', { class: 'dc-text' },
        el('p', { class: 'dc-kicker' }, kicker),
        el('h1', { class: 'dc-name item-name', tabindex: '-1', 'data-autofocus': true }, item.name),
        line)));

  // After an answer: the result on the item's row, the reason, then the next item (or See Results after the last).
  const showResult = ({ correct, correctBin, reason, left }) => {
    line.replaceChildren(el('span', { class: 'dc-result' }, resultTitle(null, correct)), binChip(binOf(correctBin) ?? { id: correctBin, label: correctBin }));
    card.classList.add(correct ? 'is-good' : 'is-try');
    card.querySelector('.bins')?.remove();
    card.append(el('p', { class: 'dc-reason' }, reason),
      el('button', { class: 'btn btn-primary dc-action', type: 'button', onclick: onNext }, left > 0 ? 'Next Item' : 'See Results'));
    announce(`${resultTitle(null, correct)} ${binOf(correctBin)?.label ?? ''}. ${reason}`);
  };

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
