// Sort My Item (SPEC.md 17.7b), opened from Home: one question at a time, Back One Step and Start Over, then the bin,
// its note and a few game items that go there too. No points, nothing saved. DOM. The question card is Learn's own
// (js/learn-cards.js), so it looks the same; the screen carries `learn` for that card's CSS.
import { el, mount } from './dom.js';
import { band, pageLede } from './band.js';
import { questionCard, fillQuestionCard } from './learn-cards.js';
import { binChip } from './book-screen.js';
import { startSort, sortPrompt, sortAnswer, sortBack, answeredCount, sortResult } from './sort-my-item.js';
import { emptyTipText, nameList } from './text.js';

/** data: the game data; flow: createFlow(data); onBack: back to Home. */
export function renderSortMyItem(root, { data, flow, onBack }) {
  let s = startSort(flow);
  const body = el('div', { class: 'sort-body' });
  const backStep = el('button', { class: 'btn btn-outline', type: 'button', onclick: () => go(sortBack(s)) }, 'Back One Step');
  const startOver = el('button', { class: 'btn btn-outline', type: 'button', onclick: () => go(startSort(flow)) }, 'Start Over');

  function go(nextState) {
    s = nextState;
    draw();
    // Keyboard and screen-reader users land on the new question (or the bin).
    body.querySelector('[data-focus]')?.focus({ preventScroll: true });
  }

  function draw() {
    const result = sortResult(data, flow, s);
    body.replaceChildren(
      s.tip ? el('p', { class: 'sort-tip', role: 'note' }, tipText(data, flow)) : null,
      result ? resultCard(result) : askCard(flow, s, (answer) => go(sortAnswer(flow, s, answer))));
    const first = answeredCount(s) === 0;
    backStep.disabled = first;
    startOver.disabled = first;
  }

  draw();
  mount(root, el('div', { class: 'screen menu learn sort-screen' },
    band({ title: 'Sort My Item', back: { label: 'Back', onClick: onBack } }),
    pageLede('Holding something? Answer one question at a time to find its bin.'),
    body,
    el('div', { class: 'sort-controls' }, backStep, startOver)));
}

function askCard(flow, s, onAnswer) {
  const prompt = sortPrompt(flow, s);
  const { card, parts } = questionCard({ id: 'sort-q' });
  fillQuestionCard(parts, { ...prompt, kind: 'question' }, answeredCount(s) + 1, (o) => ({ onclick: () => onAnswer(o.answer) }));
  parts.text.setAttribute('tabindex', '-1');
  parts.text.setAttribute('data-focus', '');
  return card;
}

function resultCard({ bin, note, also }) {
  return el('section', { class: 'question sort-result', 'aria-labelledby': 'sort-bin' },
    el('h2', { class: 'sort-result-title', id: 'sort-bin', tabindex: '-1', 'data-focus': '' }, 'It Goes In'),
    bin ? binChip(bin) : null,
    note ? el('p', { class: 'sort-note' }, note) : null,
    also.length ? el('p', { class: 'sort-also' }, `Also here: ${nameList(also.map((it) => it.name))}`) : null);
}

// "Pour any liquid into the sink and scrape any food into the Green Bin.", from the emptying node.
function tipText(data, flow) {
  const prep = flow.prepNode ?? {};
  const scrapsLabel = data.bins.find((b) => b.id === prep.scrapsTo)?.label;
  return emptyTipText({ liquidTo: prep.liquidTo, scrapsLabel });
}
