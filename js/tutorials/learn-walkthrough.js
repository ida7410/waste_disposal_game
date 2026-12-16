// The Learn the Rules walkthrough (SPEC.md 15.4): one example item, page by page.
// Pages: Meet the Item, one page per question, the Result. The questions, examples and
// options come from the real flow (js/flow.js), walking the item, so they match the game.
// Only the step's right answer works (it glows); Next always moves on. The frame (band, Skip, the tip card, Meet
// and Result) is js/tutorials/walkthrough-frame.js. DOM only.
import { el } from '../dom.js';
import { createFlow, startWalk, answerWalk, currentPrompt, destinationOf } from '../flow.js';
import { createItemState, applyAction } from '../state.js';
import { drawPrepItem } from '../art/prep-art.js';
import { itemCard as learnItemCard, questionCard, fillQuestionCard } from '../learn-cards.js';
import { startWalkthrough } from './walkthrough-frame.js';

/** The walk after the first `n` right answers. Every page is rebuilt this way, so Prev opens it in its first state. */
function walkAfter(flow, item, steps, n) {
  let walk = startWalk(flow, item);
  for (const s of steps.slice(0, n)) walk = answerWalk(flow, walk, s.right);
  return walk;
}

/**
 * steps: the walkthrough data from tutorial-data.js ({ meet, steps: [{ right, tip }], result }).
 * onFinish runs after the last page;
 * onSkip (the band's Skip) and onLeave (the band's back arrow) leave the walkthrough.
 * Returns { stop } so the caller can end it (cancels a pending page change).
 */
export function startLearnWalkthrough(root, { item, data, steps, onFinish, onSkip, onLeave }) {
  const flow = createFlow(data);
  const count = steps.steps.length;
  const last = count + 1; // page numbers: 0 Meet, 1..count the questions, last the Result

  const wt = startWalkthrough(root, {
    title: 'Learn: Example',
    screenClass: 'screen wt-screen learn',
    last,
    total: count + 1, // the questions and the result
    render: (page) => (page === 0 ? meetPage() : page === last ? resultPage() : questionPage(page - 1)),
    finish,
    onSkip,
    onLeave,
  });

  // The item card is Learn's (js/learn-cards.js): the same size and look as in the game, on every page.
  function itemCard(state) {
    const { card, art, name } = learnItemCard({ label: 'The item' });
    art.innerHTML = drawPrepItem(item, state).svg;
    name.textContent = item.name;
    return card;
  }

  function meetPage() {
    return wt.meetPage(itemCard(createItemState(item)), steps.meet, 'Next, you’ll answer questions about it, one at a time.');
  }

  function questionPage(k) {
    const s = steps.steps[k];
    const walk = walkAfter(flow, item, steps.steps, k);
    const prompt = currentPrompt(flow, walk);
    // The cup is drawn empty from the page after "Can you empty it now?" (the walk has poured it).
    const state = walk.prepped ? applyAction(createItemState(item), 'pour').state : createItemState(item);
    // The question card and its buttons are the game's (js/learn-cards.js); only the right answer works (it glows).
    const { card, parts } = questionCard({ id: 'wt-q' });
    fillQuestionCard(parts, prompt, k + 1, (o) => {
      const right = o.answer === s.right;
      return {
        class: right ? 'wt-glow' : 'wt-off',
        disabled: !right,
        onclick: right ? (e) => wt.pick(e.currentTarget, e.currentTarget.closest('.answers').querySelectorAll('button')) : null,
      };
    });
    return el('div', { class: 'wt-content' },
      itemCard(state),
      card,
      wt.tipCard(s.tip, k + 1));
  }

  function resultPage() {
    const binId = destinationOf(walkAfter(flow, item, steps.steps, count));
    const bin = data.bins.find((b) => b.id === binId);
    const state = applyAction(createItemState(item), 'pour').state;
    return wt.resultPage(itemCard(state), bin, binId, [item.reason, steps.result].join(' '));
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

  wt.show(0);
  return { stop: wt.stop };
}
