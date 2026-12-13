// Quick Sort (SPEC.md 4.1): pick the bin. Bins are buttons, so tap, click
// and keyboard all go through choose(). No dragging here (that's Prep & Sort).
import { el, announce } from '../dom.js';
import { answer, currentItem } from '../round.js';
import { prepSentence, resultHeading, resultTitle } from '../text.js';
import { binIconSvg } from '../art/bins.js';
import { drawWithLabelShowing } from '../art/prep-art.js';
import { createRoundFrame } from './round-screen.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

const MODE = 'quick-sort';
const HINT = 'Which bin does it go in? Tap a bin.';

// resume: a saved run to continue (17.4). onAnswer(round): called after each answer (full level runs only).
// ordered: keep the items in the order given (Today's sort, SPEC.md 17.1); otherwise shuffled.
export function startQuickSort(root, { bins, items, level, title, practice = false, tutorial = false, ordered = false, resume = null, onAnswer = null, onExit, onFinish }) {
  const binLabel = (id) => bins.find((b) => b.id === id)?.label ?? id;
  const binOf = (id) => bins.find((b) => b.id === id) ?? null;
  const itemEl = el('div', { class: 'item', 'aria-hidden': 'true', 'data-guide': 'item' });
  const nameEl = el('p', { class: 'item-name' });
  const hintEl = el('p', { class: 'hint' });

  const frame = createRoundFrame(root, {
    mode: MODE, level, title, items, practice, tutorial, ordered, resume, onAnswer, onExit, onFinish,
    markStageFeedback: true,
  });

  const binEls = bins.map((b) => el('button', {
    class: 'bin', type: 'button', 'data-bin': b.id, 'data-guide': targetOf.bin(b.id), style: { '--bin-color': b.color ?? '#5f6b7a' },
    onclick: () => choose(b.id),
  }, el('span', { class: 'bin-icon', html: binIconSvg(b.id) }), el('span', { class: 'bin-label' }, b.label)));

  frame.mountScreen({
    className: 'screen play',
    stageClass: 'stage',
    stageLabel: 'Item to sort',
    stage: [itemEl, nameEl, hintEl, frame.feedback],
    bins: el('nav', { class: 'bins', 'aria-label': 'Bins', style: { '--bin-count': String(bins.length) } }, binEls),
  });
  frame.start(showItem);

  function showItem() {
    const item = currentItem(frame.round);
    itemEl.innerHTML = drawWithLabelShowing(item);
    nameEl.textContent = item.name;
    hintEl.textContent = HINT;
    hintEl.style.visibility = '';
    frame.beginItem();
    for (const b of binEls) {
      b.classList.remove('is-correct', 'is-chosen', 'is-dim');
      b.disabled = false;
      b.setAttribute('aria-label', b.textContent);
    }
    announce(`Item ${frame.round.index + 1} of ${frame.round.items.length}: ${item.name}. Choose a bin.`);
  }

  function choose(binId) {
    if (!guideAllows(targetOf.bin(binId))) return;
    const ms = frame.lock();
    if (ms === null) return;
    const out = answer(frame.round, binId, ms);
    frame.commit(out.round);
    const r = out.result;
    frame.emitResult({ itemId: r.itemId, correct: r.correct, bin: binId, ms });

    for (const b of binEls) {
      const id = b.dataset.bin;
      b.disabled = true;
      b.classList.toggle('is-correct', id === r.correctBin);
      b.classList.toggle('is-chosen', id === binId);
      b.classList.toggle('is-dim', id !== r.correctBin && id !== binId);
      if (id === r.correctBin) b.setAttribute('aria-label', `${b.textContent} (right bin)`);
    }
    const heading = resultHeading(r.correct, binLabel(r.correctBin), frame.round.index);
    const prep = prepSentence(r.steps);
    frame.showFeedback({
      correct: r.correct,
      heading,
      short: resultTitle(r.outcome, r.correct),
      chip: binOf(r.correctBin),
      reason: r.reason,
      bottom: [prep ? el('p', { class: 'feedback-prep' }, prep) : null],
      speech: `${heading} ${r.reason} ${prep}`,
    });
    // Hidden by visibility, not display: the line keeps its height, so the item above never moves when the result appears.
    hintEl.style.visibility = 'hidden';
    emitGuide('answered', targetOf.bin(binId));
  }

  return { stop: frame.stop };
}
