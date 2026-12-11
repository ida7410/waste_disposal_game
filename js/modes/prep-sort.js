// Prep & Sort (SPEC.md 4.2): get the item ready (pour, lid on, ...), then put
// it in a bin by dragging it or tapping the bin. Bins check state, not just
// the item. "Can't empty it now" offers Carry it (comes back 2 items later)
// or the data's fallback bin for partial points.
import { el, announce } from '../dom.js';
import { currentItem, record, isDone, score, defer, remaining } from '../round.js';
import { createItemState, applyAction } from '../state.js';
import { scorePrep } from '../scoring.js';
import {
  actionDoneText, prepHeading, contaminationText, nextTimeSentence, stateChips, nextStepText,
} from '../text.js';
import { pendingSteps } from '../state.js';
import { binIconSvg } from '../art/bins.js';
import { drawPrepItem, splashSvg } from '../art/prep-art.js';
import { createStation } from './station.js';
import { createFlow, nodeById } from '../flow.js';
import { levelItemsFor } from '../levels.js';
import { createRoundFrame } from './round-screen.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

const MODE = 'prep-sort';

/** Tools for a level: every action any of its items needs, in the data's action order. */
export function toolsForLevel(data, level) {
  const items = levelItemsFor(data, 'prep-sort', level);

  return data.actions.filter((a) =>
    items.some((it) => it.steps.includes(a))
  );
}

// resume and onAnswer: see startQuickSort.
export function startPrepSort(root, { data, items, level, title, tools, practice = false, tutorial = false, resume = null, onAnswer = null, onExit, onFinish }) {
  const bins = data.bins;
  // Both read from the prep node in flowNodes (SPEC.md 8). cantEmptyTo is a partial leaf.
  const flow = createFlow(data);
  const cantEmptyLeaf = nodeById(flow, flow.prepNode?.cantEmptyTo);
  const cantEmptyTo = cantEmptyLeaf?.bin ?? null;
  const scrapsTo = flow.prepNode?.scrapsTo ?? null;
  const binLabel = (id) => bins.find((b) => b.id === id)?.label ?? id;
  // The note on the leaf the item ends at, e.g. the Blue Bin's note about lids.
  const exitNote = (item) => nodeById(flow, item.exitNode)?.note ?? '';

  const levelItems = items.filter((it) => it.level === level);
  const stationTools = [
    ...new Set([
      ...tools,
      ...(levelItems.some((it) => it.steps?.includes('remove-lid')) ? ['remove-lid'] : []),
    ]),
  ];

  const states = new Map(); // item id -> state (kept while an item is carried)
  const used = new Map(); // item id -> tool uses, for the straight-in bonus
  const actionLog = new Map(); // item id -> actions that changed the item, in order (sent to the API)
  const carried = new Set();
  let item = null;
  let state = null;

  const nameEl = el('p', { class: 'item-name' });
  // The state, in words, under the name (SPEC 15.3). The hint says the next step for this item.
  const stateEl = el('p', { class: 'item-state' });
  // One message line under the scene (one element, one style): the sink's message while the item is over the sink,
  // else the last thing that happened, else the hint for the next step.
  const msgEl = el('p', { class: 'message' });
  let sinkMsg = '';
  let transient = '';
  let hintText = '';
  const carryEl = el('p', { class: 'carry', hidden: true });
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
    binEls,
    scrapsBin: scrapsTo,
    onAction,
    onBin: (id) => choose(id),
    onCantEmpty: openCantPanel,
    say,
    onSink: (text) => { sinkMsg = text; if (text) announce(text); renderMessage(); },
    onNoop: () => used.set(item.id, (used.get(item.id) ?? 0) + 1),
  });

  const carryBtn = el('button', { class: 'btn', type: 'button', onclick: carry }, 'Carry it');
  const giveUpBtn = el('button', { class: 'btn', type: 'button', onclick: () => choose(cantEmptyTo, true), hidden: !cantEmptyTo },
    `Put it in ${binLabel(cantEmptyTo)}`);
  const cantPanel = el('div', { class: 'cant-panel', role: 'group', 'aria-label': 'Can’t empty it now', hidden: true },
    el('p', {}, 'Can’t empty it right now?'), carryBtn, giveUpBtn,
    el('button', { class: 'btn btn-ghost', type: 'button', onclick: closeCantPanel }, 'Cancel'));

  frame.mountScreen({
    className: 'screen play prep',
    stageClass: 'stage',
    stageLabel: 'Workstation',
    // The hint and the sink's message share one slot: the scene and the sink never move when a message changes.
    stage: [nameEl, stateEl, el('div', { class: 'scene-slot' }, station.rootEl, resultArt), el('div', { class: 'hint-slot' }, msgEl), carryEl],
    after: [cantPanel],
    // The prep tools sit in the bottom sheet, above the bins: every control is in one place (SPEC 16.4).
    sheetTop: [station.toolsEl],
    bins: el('nav', { class: 'bins', 'aria-label': 'Bins', style: { '--bin-count': String(bins.length) } }, binEls),
  });
  frame.start(showItem);

  function renderMessage() {
    msgEl.textContent = sinkMsg || transient || hintText;
  }

  function say(text) {
    transient = text;
    announce(text);
    renderMessage();
  }

  function showItem() {
    frame.beginItem();
    item = currentItem(frame.round);
    carried.delete(item.id);
    state = states.get(item.id) ?? createItemState(item);
    nameEl.textContent = item.name;
    stateEl.textContent = stateChips(state).join(' · ');
    hintText = nextStepText(pendingSteps(item, state));
    station.rootEl.style.visibility = '';
    station.toolsEl.style.visibility = '';
    station.show(item, state);
    resultArt.hidden = true;
    closeCantPanel();
    msgEl.hidden = false;
    transient = '';
    sinkMsg = '';
    renderMessage();
    for (const b of binEls) {
      b.classList.remove('is-correct', 'is-chosen', 'is-dim');
      b.querySelector('.splash')?.remove();
      b.disabled = false;
      b.setAttribute('aria-label', b.textContent);
    }
    carryEl.hidden = carried.size === 0;
    carryEl.textContent = `Carrying: ${[...carried].map((id) => frame.round.items.find((i) => i.id === id)?.name).join(', ')}`;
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
    const note = ['lid', 'remove-lid'].includes(action) ? exitNote(item) : '';
    const done = actionDoneText(action, { scrapsLabel: scrapsTo ? binLabel(scrapsTo) : null });
    sinkMsg = '';
    hintText = nextStepText(pendingSteps(item, state));
    say(note ? `${done} ${note}` : done);
    station.render(state);
    stateEl.textContent = stateChips(state).join(' · ');
  }

  function openCantPanel() {
    const left = remaining(frame.round);
    carryBtn.disabled = left === 0;
    carryBtn.textContent = left === 0 ? 'Carry it (this is the last item)' : `Carry it (back in ${Math.min(2, left)})`;
    cantPanel.hidden = false;
    station.toolsEl.hidden = true;
    (carryBtn.disabled ? giveUpBtn : carryBtn).focus();
  }

  function closeCantPanel() {
    cantPanel.hidden = true;
    if (!frame.isAnswered()) station.toolsEl.hidden = false;
  }

  function carry() {
    if (frame.isAnswered() || remaining(frame.round) === 0) return;
    states.set(item.id, state);
    carried.add(item.id);
    frame.setRound(defer(frame.round, 2));
    station.freeze();
    showItem();
    say('You’re carrying it. It comes back soon.');
  }

  function choose(binId, gaveUp = false) {
    if (!binId || !guideAllows(targetOf.bin(binId))) return;
    const ms = frame.lock();
    if (ms === null) return;
    station.freeze();
    const actionsUsed = used.get(item.id) ?? 0;
    const actions = actionLog.get(item.id) ?? [];
    const r = {
      ...scorePrep(item, state, binId, { gaveUp, actionsUsed }),
      ms,
      // Replayed by the server in this order; noops are tool presses that did nothing.
      answer: { itemId: item.id, ms, bin: binId, actions, noops: Math.max(0, actionsUsed - actions.length), gaveUp },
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

  function showFeedback(r) {
    const heading = prepHeading(r.outcome, binLabel(r.correctBin));
    let extra = '';
    if (r.splash) extra = contaminationText(binLabel(r.chosenBin));
    else if (r.outcome === 'gave-up') extra = cantEmptyLeaf?.note ?? '';
    const prep = r.correct ? '' : nextTimeSentence(r.pending);
    // The scene stays where it is (the item does not move when the result appears, ui-fixes-3 point 9): only the tools go.
    station.toolsEl.style.visibility = 'hidden';
    cantPanel.hidden = true;
    msgEl.hidden = true;
    frame.showFeedback({
      correct: r.correct,
      heading,
      short: r.correct ? '✓ Right!' : '↻ Not quite',
      chip: bins.find((b) => b.id === r.correctBin) ?? null,
      reason: r.reason,
      bottom: [
        extra ? el('p', { class: 'feedback-extra' }, extra) : null,
        prep ? el('p', { class: 'feedback-prep' }, prep) : null,
      ],
      speech: `${heading} ${r.reason} ${extra} ${prep}`,
    });
  }

  return { stop: frame.stop };
}
