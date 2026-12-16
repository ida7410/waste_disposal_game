// Learn's shared parts (round 14, SPEC 16.4 "Learn layout rules"): the item card, the question card and its answer
// buttons. Learn the Rules (every chapter, every question) and its How to Play walkthrough build them here, so they
// look and behave the same; their screens carry the `learn` class, which the CSS for these parts is scoped to.
// Sizes change only with the screen's height (css/style.css, "Learn: one set of rules"). DOM only.
import { el } from './dom.js';
import { tipBlock } from './tip.js';

/**
 * The item card: the picture, the name and, under the name, any `extra` nodes (Learn's "Read label" link).
 * Returns { card, art, name }; the caller draws the picture into `art` and sets `name`'s text.
 */
export function itemCard({ extra = [], label = null } = {}) {
  const art = el('div', { class: 'item ask-art', 'aria-hidden': 'true' });
  const name = el('p', { class: 'item-name' });
  const card = el('div', { class: 'ask-item', 'aria-label': label, role: label ? 'group' : null },
    art, el('div', { class: 'ask-item-info' }, name, ...extra));
  return { card, art, name };
}

/**
 * The question card: "Question N", the question, its examples note, a closed "Good to Know" when the question has one,
 * and the answer buttons. Returns { card, parts }.
 */
export function questionCard({ id }) {
  const parts = {
    num: el('p', { class: 'card-kicker' }),
    text: el('h2', { class: 'question-text', id }),
    note: el('p', { class: 'question-note' }),
    tip: el('div', { class: 'question-tip', hidden: true }),
    answers: el('div', { class: 'answers' }),
  };
  const card = el('section', { class: 'question', 'aria-labelledby': id },
    parts.num, parts.text, parts.note, parts.tip, parts.answers);
  return { card, parts };
}

/**
 * Fills a question card for one prompt (js/flow.js currentPrompt) as question number `n`: the question, its
 * "For example: ..." note and its answers (Yes / No side by side). answer(option, index) gives each button's extra
 * props ({ class, onclick, disabled, ... }).
 */
export function fillQuestionCard({ num, text, note, tip, answers }, prompt, n, answer = () => ({})) {
  num.textContent = `Question ${n}`;
  text.textContent = prompt.text;
  answers.replaceChildren(...prompt.options.map((o, i) => {
    const { class: extraClass = '', ...props } = answer(o, i) ?? {};
    return el('button', { ...props, class: `btn answer${extraClass ? ` ${extraClass}` : ''}`, type: 'button', 'data-answer': o.answer },
      el('span', { class: 'answer-label' }, o.label));
  }));
  note.textContent = prompt.examples ? `For example: ${prompt.examples}` : '';
  note.hidden = !prompt.examples;
  // A new question starts with Good to Know closed (or none).
  if (tip) {
    tip.replaceChildren(...(prompt.goodToKnow ? [tipBlock(prompt.goodToKnow)] : []));
    tip.hidden = !prompt.goodToKnow;
  }
}
