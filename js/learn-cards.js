// Learn's shared parts (round 14, SPEC 16.4 "Learn layout rules"): the item card, the question card and its answer
// buttons. Learn the Rules (every chapter, every question) and its How to Play walkthrough build them here, so they
// look and behave the same; their screens carry the `learn` class, which the CSS for these parts is scoped to.
// Sizes change only with the screen's height (css/style.css, "Learn: one set of rules"). DOM only.
import { el } from './dom.js';

/**
 * The item card: the picture, the name and, under the name, any `extra` nodes (Learn's "Read label" link).
 * Returns { card, art, name }; the caller draws the picture into `art` and sets `name`'s text.
 */
export function itemCard({ extra = [], guide = null, label = null } = {}) {
  const art = el('div', { class: 'item ask-art', 'aria-hidden': 'true' });
  const name = el('p', { class: 'item-name' });
  const card = el('div', { class: 'ask-item', 'data-guide': guide, 'aria-label': label, role: label ? 'group' : null },
    art, el('div', { class: 'ask-item-info' }, name, ...extra));
  return { card, art, name };
}

/** The question card: "Question N", the question, its examples note and the answer buttons. Returns { card, parts }. */
export function questionCard({ id, guide = null }) {
  const parts = {
    num: el('p', { class: 'card-kicker' }),
    text: el('h2', { class: 'question-text', id }),
    note: el('p', { class: 'question-note' }),
    answers: el('div', { class: 'answers' }),
  };
  const card = el('section', { class: 'question', 'aria-labelledby': id, 'data-guide': guide },
    parts.num, parts.text, parts.note, parts.answers);
  return { card, parts };
}

/**
 * Fills a question card for one prompt (js/flow.js currentPrompt) as question number `n`.
 * Yes / No are two buttons side by side; "What is it mostly?" is a 2 x 2 grid of the same buttons, each with a small
 * grey examples line. answer(option, index) gives each button's extra props ({ class, onclick, disabled, ... }) and,
 * optionally, `examples` to show in place of the option's own.
 */
export function fillQuestionCard({ num, text, note, answers }, prompt, n, answer = () => ({})) {
  const choice = prompt.kind === 'choice';
  num.textContent = `Question ${n}`;
  text.textContent = prompt.text;
  answers.className = `answers${choice ? ' is-choice' : ''}`;
  const shown = []; // [label, examples] of each choice button, for the note below
  answers.replaceChildren(...prompt.options.map((o, i) => {
    const { class: extraClass = '', examples = o.examples, ...props } = answer(o, i) ?? {};
    if (choice && examples) shown.push([o.label, examples]);
    return el('button', { ...props, class: `btn answer${extraClass ? ` ${extraClass}` : ''}`, type: 'button', 'data-answer': o.answer },
      el('span', { class: 'answer-label' }, o.label),
      choice && examples ? el('span', { class: 'answer-examples' }, examples) : null);
  }));
  // A choice's examples also go in the note (as since round 5): on short screens the buttons show only their label and
  // the note (which scrolls) carries the examples; on taller screens the buttons show them and the note is hidden (CSS).
  if (choice) note.replaceChildren(...shown.map(([label, ex]) => el('span', { class: 'choice-ex' }, el('b', {}, label), `: ${ex}`)));
  else note.textContent = prompt.examples ? `For example: ${prompt.examples}` : '';
  note.hidden = choice ? !shown.length : !prompt.examples;
  note.classList.toggle('is-choice-note', choice);
}
