// Bin Day workstation: the item in the middle of the scene and the tool buttons. Buttons only (round 21, owner's
// choice): nothing is dragged; there is no sink, Tilt handle or loose lid, and the bins are tapped.
// Nothing on screen names the item's state or the step it needs: the player reads it from the drawing.
// It never changes state: finished actions are reported with onAction(action) (the data's actions: pour, scrape,
// lid, remove-lid, tape, flip), and the mode calls render() with the new state.
import { el } from '../dom.js';
import { drawPrepItem, itemLayout } from '../art/prep-art.js';
import { canApply, blockedReason } from '../state.js';
import { toolLabel, nothingToDoText, stateChips } from '../text.js';
import * as fallback from '../interactions/fallback.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

// Emptying with the lid on (round 20): Empty looks disabled. Up to this Bin Day level a tap says why (and counts as a
// tool use); in harder levels nothing happens, and the next-step line and the lid note are hidden
// (js/modes/prep-sort.js). It goes by the item's binDayLevel.
export const LID_HINT_MAX_LEVEL = 2;
export const lidHintFor = (item) => (item?.binDayLevel ?? 1) <= LID_HINT_MAX_LEVEL;
const REMOVE_LID_FIRST = 'Remove the lid before emptying.';

/** The data actions one Empty tap does: pour out the liquid and scrape out the food (round 21: one button). */
export function emptyActions(state) {
  return ['pour', 'scrape'].filter((a) => canApply(state, a));
}

/** Empty waits for the lid while the lid is on (round 20). */
export function emptyBlocked(state) {
  return blockedReason(state, 'pour') === 'remove-lid-first';
}

const EMPTY_MS = 500; // the contents fade out, then the empty drawing shows
const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * tools: tool ids offered (empty, lid, remove-lid, tape, flip). Callbacks: onAction(action), onNoop(action), say(text).
 */
export function createStation({ tools, onAction, onNoop, say }) {
  const art = el('div', { class: 'item-art' });
  const itemEl = el('div', { class: 'item', 'data-guide': 'item' }, art);
  const holder = el('div', { class: 'item-holder', 'aria-hidden': 'true' }, itemEl);
  // State is shown in the drawing only, so the player has to notice it.
  // Screen-reader users can't see the drawing, so they get it as hidden text.
  const stateDesc = el('p', { class: 'sr-only state-desc' });
  const toolBtns = tools.map((a) => el('button', { class: 'btn tool', type: 'button', 'data-action': a, 'data-guide': targetOf.tool(a), onclick: () => useTool(a) }, toolLabel(a)));

  const rootEl = el('div', { class: 'station' }, stateDesc, el('div', { class: 'bench' }, holder));
  const toolsEl = el('div', { class: 'tools', role: 'group', 'aria-label': 'Prep tools' }, toolBtns);

  let item = null;
  let state = null;
  let busy = false;
  let timer = null;

  function show(nextItem, nextState) {
    item = nextItem;
    // The item's size and place come from its class and measured drawing, once per item (not from its state).
    const lay = itemLayout(item.id);
    holder.style.setProperty('--hs', String(lay.side));
    holder.style.setProperty('--ox', String(lay.offsetX));
    holder.style.setProperty('--bp', String(lay.bottomPad));
    holder.style.setProperty('--vh', String(lay.visibleHeight));
    render(nextState);
  }

  function render(nextState) {
    state = nextState;
    busy = false;
    stop();
    art.innerHTML = drawPrepItem(item, state).svg;
    const words = stateChips(state);
    stateDesc.textContent = words.length ? `It looks like: ${words.join(', ').toLowerCase()}.` : '';
    // Empty looks disabled while the lid is on, but still takes a tap (see useTool).
    for (const b of toolBtns) setOff(b, b.dataset.action === 'empty' && emptyBlocked(state));
  }

  function setOff(b, off) {
    b.classList.toggle('is-off', off);
    if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
  }

  function useTool(tool) {
    if (!item || busy || !guideAllows(targetOf.tool(tool))) return;
    if (tool === 'empty') {
      if (emptyBlocked(state)) {
        // Harder levels: the disabled-looking button does nothing, and the tap isn't counted.
        if (!lidHintFor(item)) return;
        onNoop(tool);
        say(REMOVE_LID_FIRST);
        return;
      }
      const actions = emptyActions(state);
      if (!actions.length) { onNoop(tool); return; } // already empty: no message (owner's choice)
      busy = true;
      itemEl.classList.add('is-emptying');
      timer = setTimeout(() => {
        timer = null;
        itemEl.classList.remove('is-emptying');
        for (const a of actions) onAction(a);
        emitGuide('emptied', targetOf.tool('empty'));
      }, reducedMotion() ? 0 : EMPTY_MS);
      return;
    }
    if (!canApply(state, tool)) {
      onNoop(tool);
      const text = nothingToDoText(tool);
      if (text) say(text);
      return;
    }
    busy = true;
    fallback.start(holder, state, () => {
      onAction(tool);
      if (tool === 'lid') emitGuide('lid-on', targetOf.tool(tool));
    }, { action: tool, reducedMotion: reducedMotion() });
  }

  function stop() {
    if (timer) clearTimeout(timer);
    timer = null;
    itemEl.classList.remove('is-emptying');
    fallback.stop();
  }

  /** Stop everything (after the item is binned). */
  function freeze() {
    stop();
    item = null;
    for (const b of toolBtns) setOff(b, false);
  }

  return { rootEl, toolsEl, show, render, freeze, destroy: freeze };
}
