// Prep & Sort (SPEC.md 4.2): get the item ready with the tool buttons (Empty, lid, ...), then tap a bin.
// Buttons only since round 21. Bins check state, not just the item. Bin Day has no "Can't empty it now"
// (removed in 0.4.0, round 19); Learn the Rules still asks it.
import { el, announce } from '../dom.js';
import { currentItem, record, isDone, score } from '../round.js';
import { createItemState, applyAction } from '../state.js';
import { scorePrep } from '../scoring.js';
import {
  actionDoneText, prepHeading, scoreLineParts, contaminationText, nextTimeSentence, stateChips, nextStepText, resultTitle,
} from '../text.js';
import { pendingSteps, blockedReason } from '../state.js';
import { binIconSvg } from '../art/bins.js';
import { drawPrepItem, splashSvg, labelWord } from '../art/prep-art.js';
import { createStation, lidHintFor } from './station.js';
import { createFlow, nodeById } from '../flow.js';
import { levelsFor } from '../levels.js';
import { createRoundFrame } from './round-screen.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

const MODE = 'prep-sort';

/** The next-step line. With the lid on, emptying waits, so the lid comes first (round 20: every lidded item starts capped). */
function hintFor(item, state) {
  // Levels 3 and 4 show no next-step line: it would give the lid answer away (round 20, owner's choice).
  if (!lidHintFor(item)) return '';
  const steps = pendingSteps(item, state);
  if (steps[0] && blockedReason(state, steps[0]) === 'remove-lid-first') return nextStepText(['remove-lid']);
  return nextStepText(steps);
}

/**
 * Tools for Bin Day: every action any Bin Day item needs, in the data's action order, in every level (0.5.0),
 * so the buttons don't give the answer away. `level` is kept for callers; it no longer narrows the list.
 */
export function toolsForLevel(data, level) { // eslint-disable-line no-unused-vars
  const items = levelsFor(data, 'prep-sort').flatMap((l) => l.items);

  // Pour out and Scrape are one Empty button (round 21); Lid On and Lid Off are one toggle, and Read label is a link
  // under the name, not a tool (round 22). The data and the server keep pour, scrape, lid, remove-lid and flip.
  const used = data.actions.filter((a) => items.some((it) => it.steps.includes(a)));
  const merged = { pour: 'empty', scrape: 'empty', 'remove-lid': 'lid' };
  return [...new Set(used.filter((a) => a !== 'flip').map((a) => merged[a] ?? a))];
}

// resume and onAnswer: see startQuickSort.
export function startPrepSort(root, { data, items, level, title, tools, practice = false, tutorial = false, resume = null, onAnswer = null, onExit, onFinish }) {
  const bins = data.bins;
  // Read from the prep node in flowNodes (SPEC.md 8).
  const flow = createFlow(data);
  const binLabel = (id) => bins.find((b) => b.id === id)?.label ?? id;
  // The note on the leaf the item ends at, e.g. the Blue Bin's note about lids.
  const exitNote = (item) => nodeById(flow, item.exitNode)?.note ?? '';

  // Every level shows every Bin Day action (0.5.0): Lid On and Remove Lid included.
  const stationTools = [...new Set(tools)];

  const states = new Map(); // item id -> state
  const used = new Map(); // item id -> tool uses (wrong taps = uses that changed nothing)
  const actionLog = new Map(); // item id -> actions that changed the item, in order (sent to the API)
  let item = null;
  let state = null;

  const nameEl = el('p', { class: 'item-name' });
  // Read label sits under the name, as in Learn the Rules (round 22, owner's choice). A link, not a tool button.
  // Round 24 (owner's choice, like Learn): it shows a tag with the label's word beside the item and becomes "Hide label".
  // Only the first read counts (the flip step); hiding and showing again count nothing.
  const labelBtn = el('button', { class: 'btn-link read-label', type: 'button', 'aria-expanded': 'false', 'data-guide': targetOf.tool('flip'), onclick: toggleLabel }, 'Read label');
  let labelShown = false;
  // The state, in words, under the name (SPEC 15.3). The hint says the next step for this item.
  const stateEl = el('p', { class: 'item-state' });
  // One message line under the scene (one element, one style): the last thing that happened, else the hint for the next step.
  const msgEl = el('p', { class: 'message' });
  const hintSlot = el('div', { class: 'hint-slot' }, msgEl);
  let transient = '';
  let hintText = '';
  const resultArt = el('div', { class: 'item result-art', 'aria-hidden': 'true', hidden: true });

  const frame = createRoundFrame(root, {
    mode: MODE, level, title, items, practice, tutorial, resume, onAnswer, onExit, onFinish,
    onStop: () => station.destroy(),
  });

  const binEls = bins.map((b) => el('button', {
    class: 'bin', type: 'button', 'data-bin': b.id, 'data-guide': targetOf.bin(b.id), style: { '--bin-color': b.color ?? '#5f6b7a' },
    onclick: () => choose(b.id),
  }, el('span', { class: 'bin-icon', html: binIconSvg(b.id) }), el('span', { class: 'bin-label' }, b.label)));

  const station = createStation({
    tools: stationTools,
    onAction,
    say,
    // A tap that did nothing is a wrong tap (-1, round 25); Read label is always free, so it isn't counted.
    onNoop: (action) => { if (action !== 'flip') used.set(item.id, (used.get(item.id) ?? 0) + 1); },
  });

  frame.mountScreen({
    className: 'screen play prep',
    stageClass: 'stage',
    stageLabel: 'Workstation',
    // The hint and the last action's message share one slot: the scene never moves when a message changes.
    // Round 23 (owner's choice, like the other modes): the instruction on top, the item big in the middle, then the
    // name, Read label and the state line under it.
    // Round 24: the state chips move above the item (owner's choice).
    stage: [hintSlot, stateEl, el('div', { class: 'scene-slot' }, station.rootEl, resultArt), nameEl, labelBtn],
    // The prep tools sit in the bottom sheet, above the bins: every control is in one place (SPEC 16.4).
    sheetTop: [station.toolsEl],
    bins: el('nav', { class: 'bins', 'aria-label': 'Bins', style: { '--bin-count': String(bins.length) } }, binEls),
  });
  frame.start(showItem);

  // The state as chips (round 23c, owner's report: the grey line was hard to see), e.g. "Has liquid" "Lid on".
  function showState() {
    stateEl.replaceChildren(...stateChips(state).map((w) => el('span', { class: 'state-chip' }, w)));
    recenter();
  }

  // Round 26 (owner's choice): the card keeps its size and the item keeps its size, but when the message line or the
  // state line is empty, what is showing is centred in the card (no wide gap on top). The empty lines still hold their
  // place, so the item never resizes; the content slides by half the empty height (css: --lift-*).
  // Round 27 (owner's choice): when only one line is empty, the item slides by the same amount (half the state line)
  // whichever line it is, so it stays still when the chip and the message swap.
  function recenter() {
    const stage = hintSlot.parentElement;
    if (!stage || frame.isAnswered()) return;
    const gap = parseFloat(getComputedStyle(stage).rowGap) || 0;
    const hintEmpty = !msgEl.hidden && !msgEl.textContent;
    const stateEmpty = !stateEl.childElementCount;
    let hint = 0;
    let st = 0;
    let rest = 0;
    if (hintEmpty && stateEmpty) {
      const hintH = hintSlot.offsetHeight + gap;
      const half = (hintH + stateEl.offsetHeight + gap) / 2;
      hint = half;
      st = half - hintH;
      rest = -half;
    } else if (hintEmpty || stateEmpty) {
      const d = (stateEl.offsetHeight + gap) / 2;
      hint = d;
      st = -d;
      rest = -d;
    }
    stage.style.setProperty('--lift-hint', `${hint}px`);
    stage.style.setProperty('--lift-state', `${st}px`);
    stage.style.setProperty('--lift-rest', `${rest}px`);
  }
  const onResize = () => recenter();
  globalThis.addEventListener?.('resize', onResize);

  function setLabelShown(on) {
    labelShown = on;
    station.showLabelTag(on ? labelWord(item.id) : null);
    labelBtn.textContent = on ? 'Hide label' : 'Read label';
    labelBtn.setAttribute('aria-expanded', String(on));
  }

  function toggleLabel() {
    if (!item || frame.isAnswered() || !guideAllows(targetOf.tool('flip'))) return;
    if (!labelShown && !state.labelRead) station.readLabel(); // the first read is the flip step
    setLabelShown(!labelShown);
    if (labelShown) announce(`The label: ${labelWord(item.id)}.`);
  }

  function renderMessage() {
    msgEl.textContent = transient || hintText;
    recenter();
  }

  function say(text) {
    transient = text;
    announce(text);
    renderMessage();
  }

  function showItem() {
    frame.beginItem();
    item = currentItem(frame.round);
    state = states.get(item.id) ?? createItemState(item);
    nameEl.textContent = item.name;
    showState();
    hintText = hintFor(item, state);
    station.rootEl.style.visibility = '';
    station.toolsEl.style.visibility = '';
    labelBtn.style.visibility = '';
    setLabelShown(false);
    station.show(item, state);
    resultArt.hidden = true;
    msgEl.hidden = false;
    transient = '';
    renderMessage();
    for (const b of binEls) {
      b.classList.remove('is-correct', 'is-chosen', 'is-dim');
      b.querySelector('.splash')?.remove();
      b.disabled = false;
      b.setAttribute('aria-label', b.textContent);
    }
    const chips = stateChips(state).join(', ');
    announce(`Item ${frame.round.index + 1} of ${frame.round.items.length}: ${item.name}. ${chips}`);
  }

  function onAction(action) {
    if (frame.isAnswered()) return;
    const out = applyAction(state, action);
    state = out.state;
    if (out.changed) actionLog.set(item.id, [...(actionLog.get(item.id) ?? []), action]);
    states.set(item.id, state);
    used.set(item.id, (used.get(item.id) ?? 0) + 1);
    // The Blue Bin's lid note gives the answer away, so levels 3 and 4 leave it out (round 20).
    const note = ['lid', 'remove-lid'].includes(action) && lidHintFor(item) ? exitNote(item) : '';
    const done = actionDoneText(action);
    hintText = hintFor(item, state);
    // Round 27 (owner's choice): Read label shows no message, the tag beside the item already shows the label; the
    // message line keeps what it showed before.
    if (action === 'flip') renderMessage();
    else say(note ? `${done} ${note}` : done);
    station.render(state);
    showState();
  }

  function choose(binId) {
    if (!binId || !guideAllows(targetOf.bin(binId))) return;
    const ms = frame.lock();
    if (ms === null) return;
    station.freeze();
    labelBtn.style.visibility = 'hidden';
    const actionsUsed = used.get(item.id) ?? 0;
    const actions = actionLog.get(item.id) ?? [];
    const r = {
      ...scorePrep(item, state, binId, { noops: Math.max(0, actionsUsed - actions.length) }),
      ms,
      // Replayed by the server in this order; noops are tool presses that did nothing.
      answer: { itemId: item.id, ms, bin: binId, actions, noops: Math.max(0, actionsUsed - actions.length) },
    };
    frame.commit(record(frame.round, r).round);
    frame.emitResult({ itemId: r.itemId, correct: r.correct, bin: binId, ms, outcome: r.outcome });
    markBins(r, binId);
    showFeedback(r);
    emitGuide('binned', targetOf.bin(binId));
  }

  function markBins(r, binId) {
    for (const b of binEls) {
      const id = b.dataset.bin;
      b.disabled = true;
      b.classList.toggle('is-correct', id === r.correctBin);
      b.classList.toggle('is-chosen', id === binId);
      b.classList.toggle('is-dim', id !== r.correctBin && id !== binId);
      if (id === r.correctBin) b.setAttribute('aria-label', `${b.textContent} (right bin)`);
      if (r.splash && id === binId) b.append(el('span', { class: 'splash', 'aria-hidden': 'true', html: splashSvg() }));
    }
  }

  function lineOf(r) {
    return scoreLineParts({ points: r.points, missedSteps: r.missedSteps, wrongTaps: r.wrongTaps, wrongBin: r.outcome === 'wrong' });
  }

  function scoreLine(r) {
    const { score, why } = lineOf(r);
    // Round 25c (owner's choice): the score is a chip at the start of the line, so it reads as the score.
    return el('p', { class: 'feedback-score' },
      el('span', { class: 'score-chip', 'aria-label': `Score ${score}` }, score),
      why ? el('span', { class: 'feedback-score-why' }, why) : null);
  }

  function scoreText(r) {
    const { score, why } = lineOf(r);
    return `Score ${score}.${why ? ` ${why}.` : ''}`;
  }

  function showFeedback(r) {
    const heading = prepHeading(r.outcome, binLabel(r.correctBin));
    let extra = '';
    if (r.splash) extra = contaminationText(binLabel(r.chosenBin));
    const prep = r.correct ? '' : nextTimeSentence(r.pending);
    // The scene stays where it is (the item does not move when the result appears, ui-fixes-3 point 9): only the tools go.

    msgEl.hidden = true;
    frame.showFeedback({
      correct: r.correct,
      heading,
      short: resultTitle(r.outcome, r.correct),
      chip: bins.find((b) => b.id === r.correctBin) ?? null,
      // Round 25b: the score and what cost points, under the title (owner's choice).
      top: [scoreLine(r)],
      reason: r.reason,
      bottom: [
        extra ? el('p', { class: 'feedback-extra' }, extra) : null,
        prep ? el('p', { class: 'feedback-prep' }, prep) : null,
      ],
      speech: `${heading} ${scoreText(r)} ${r.reason} ${extra} ${prep}`,
    });
  }

  return { stop: () => { globalThis.removeEventListener?.('resize', onResize); return frame.stop(); } };
}
