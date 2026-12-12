// The Learn the Rules walkthrough (SPEC.md 15.4): one example item, page by page.
// Pages: Meet the Item, one page per question, the Result. The questions, examples and
// options come from the real flow (js/flow.js), walking the item, so they match the game.
// Only the step's right answer works (it glows); Next always moves on. DOM only.
import { el } from '../dom.js';
import { band } from '../band.js';
import { createFlow, startWalk, answerWalk, currentPrompt, destinationOf } from '../flow.js';
import { createItemState, applyAction } from '../state.js';
import { drawPrepItem } from '../art/prep-art.js';

const GREEN_MS = 450; // the right answer shows its check this long, then the next page opens

/** The walk after the first `n` right answers. Every page is rebuilt this way, so Prev opens it in its first state. */
function walkAfter(flow, item, steps, n) {
  let walk = startWalk(flow, item);
  for (const s of steps.slice(0, n)) walk = answerWalk(flow, walk, s.right);
  return walk;
}

// **bold** becomes <strong>; everything else is plain text (the same rule as js/guide/coach.js).
function richText(s) {
  return s.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? el('strong', {}, part) : part));
}

/**
 * steps: the walkthrough data from tutorial-data.js ({ meet, steps: [{ right, tip, short? }], result }).
 * `short` on a choice step maps each answer to its short example. onFinish runs after the last page;
 * onSkip (the band's Skip) and onLeave (the band's back arrow) leave the walkthrough.
 * Returns { stop } so the caller can end it (cancels a pending page change).
 */
export function startLearnWalkthrough(root, { item, data, steps, onFinish, onSkip, onLeave }) {
  const flow = createFlow(data);
  const count = steps.steps.length;
  const total = count + 1; // the questions and the result
  const last = count + 1; // page numbers: 0 Meet, 1..count the questions, last the Result
  let page = 0;
  let timer = null;

  function show(n) {
    clearTimeout(timer);
    timer = null;
    page = Math.max(0, Math.min(last, n));
    let content;
    if (page === 0) content = meetPage();
    else if (page === last) content = resultPage();
    else content = questionPage(page - 1);
    root.replaceChildren(el('div', { class: 'screen wt-screen' }, chrome(), content));
    // Focus the band title as mount() does, without scrolling: each page starts at the top.
    root.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function chrome() {
    const header = band({ title: 'Learn: Example', back: { label: 'Back', onClick: () => leave(onLeave) } });
    header.querySelector('.band-row').append(
      el('button', { class: 'wt-skip', type: 'button', onclick: () => leave(onSkip) }, 'Skip')
    );
    return header;
  }

  function leave(fn) {
    clearTimeout(timer);
    timer = null;
    fn();
  }

  function itemCard(state, big = false) {
    return el('section', { class: `wt-card wt-item${big ? ' wt-big' : ''}`, 'aria-label': 'The item' },
      el('div', { class: 'wt-art', 'aria-hidden': 'true', html: drawPrepItem(item, state).svg }),
      el('p', { class: 'wt-name' }, item.name));
  }

  function meetPage() {
    return el('div', { class: 'wt-content' },
      itemCard(createItemState(item), true),
      el('section', { class: 'wt-card' },
        el('h2', {}, 'Meet the Item'),
        el('ol', { class: 'wt-points' },
          steps.meet.map((text, i) => el('li', {},
            el('span', { class: 'wt-dot', 'aria-hidden': 'true' }, String(i + 1)),
            el('span', {}, richText(text))))),
        el('p', { class: 'wt-lede' }, 'Next, you’ll answer questions about it, one at a time.')),
      el('button', { class: 'btn btn-primary wt-start', type: 'button', onclick: () => show(1) }, 'Start'));
  }

  function questionPage(k) {
    const s = steps.steps[k];
    const walk = walkAfter(flow, item, steps.steps, k);
    const prompt = currentPrompt(flow, walk);
    // The cup is drawn empty from the page after "Can you empty it now?" (the walk has poured it).
    const state = walk.prepped ? applyAction(createItemState(item), 'pour').state : createItemState(item);
    const choice = prompt.kind === 'choice';
    const answers = prompt.options.map((o) => {
      const right = o.answer === s.right;
      const short = choice ? s.short?.[o.answer] ?? '' : '';
      return el('button', {
        class: right ? 'wt-answer wt-glow' : 'wt-answer wt-off',
        type: 'button',
        disabled: !right,
        'data-answer': o.answer,
        onclick: right ? (e) => pick(e.currentTarget) : null
      }, el('span', {}, o.label), short ? el('small', {}, short) : null);
    });
    return el('div', { class: 'wt-content' },
      itemCard(state),
      el('section', { class: 'wt-card', 'aria-labelledby': 'wt-q' },
        el('p', { class: 'wt-kicker' }, `Question ${k + 1}`),
        el('h2', { class: 'wt-qtext', id: 'wt-q' }, prompt.text),
        prompt.examples ? el('p', { class: 'wt-note' }, `e.g. ${prompt.examples}`) : null,
        el('div', { class: choice ? 'wt-answers wt-choice' : 'wt-answers' }, answers)),
      tipCard(s.tip, k + 1));
  }

  // The right answer turns green with a check, then the next page opens.
  function pick(btn) {
    if (timer) return;
    btn.classList.replace('wt-glow', 'wt-right');
    btn.append(el('span', { class: 'wt-check', 'aria-hidden': 'true' }, '✓'));
    btn.closest('.wt-answers').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    timer = setTimeout(() => show(page + 1), GREEN_MS);
  }

  function resultPage() {
    const walk = walkAfter(flow, item, steps.steps, count);
    const binId = destinationOf(walk);
    const bin = data.bins.find((b) => b.id === binId);
    const state = applyAction(createItemState(item), 'pour').state;
    const chip = el('span', { class: 'wt-bin', style: { '--wt-bin': bin?.color ?? 'var(--color-brand)' } }, bin?.label ?? binId);
    return el('div', { class: 'wt-content' },
      itemCard(state),
      el('section', { class: 'wt-card' },
        el('p', { class: 'wt-kicker' }, 'Result'),
        el('h2', { class: 'wt-result' }, 'It goes in the ', chip),
        el('button', { class: 'btn btn-primary wt-finish wt-glow', type: 'button', onclick: () => leave(finish) }, 'Finish Tutorial')),
      tipCard([item.reason, steps.result].join(' '), total));
  }

  // The explanation card: under the question, with a pointer up to it.
  function tipCard(text, n) {
    return el('div', { class: 'wt-tip', role: 'status' },
      el('p', {}, richText(text)),
      el('div', { class: 'wt-nav' },
        el('button', { class: 'btn wt-prev', type: 'button', disabled: n === 1, onclick: () => show(page - 1) }, '‹ Prev'),
        el('span', { class: 'wt-count' }, `${n} of ${total}`),
        el('button', { class: 'btn btn-primary wt-next', type: 'button', onclick: () => (page === last ? leave(finish) : show(page + 1)) },
          page === last ? 'Finish' : 'Next ›')));
  }

  // Finishing hands the path the item took (each question and its right answer, then the bin) to the
  // completion screen.
  function finish() {
    const lines = steps.steps.map((s, n) => {
      const prompt = currentPrompt(flow, walkAfter(flow, item, steps.steps, n));
      return { question: prompt.text, answer: prompt.options.find((o) => o.answer === s.right)?.label ?? s.right };
    });
    const binId = destinationOf(walkAfter(flow, item, steps.steps, count));
    const bin = data.bins.find((b) => b.id === binId);
    onFinish?.({ itemName: item.name, lines, bin: bin?.label ?? binId });
  }

  show(0);
  return { stop() { clearTimeout(timer); timer = null; } };
}
