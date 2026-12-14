// Prep & Sort workstation: the item (drag it to the sink or into a bin), the
// sink, a loose cap and the level's tool buttons.
// Nothing on screen names the item's state or the step it needs: the player
// reads it from the drawing.
// It runs the interactions but never changes state: finished actions are
// reported with onAction(action), and the mode calls render() with the new state.
import { el } from '../dom.js';
import { attachDrag } from '../drag.js';
import { drawPrepItem, setFill, itemLayout } from '../art/prep-art.js';
import { sinkSvg } from '../art/sink.js';
import { canApply, blockedReason } from '../state.js';
import { toolLabel, nothingToDoText, stateChips } from '../text.js';
import * as pour from '../interactions/pour.js';
import * as lid from '../interactions/lid.js';
import * as removeLid from '../interactions/remove-lid.js';
import * as fallback from '../interactions/fallback.js';
import * as scrape from '../interactions/scrape.js';
import * as rinse from '../interactions/rinse.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

const EMPTY_FIRST = 'Empty it first, then put the lid on.';
const REMOVE_LID_FIRST = { scrape: 'Remove the lid before scraping out the food.', pour: 'Remove the lid before pouring it out.' };
// Emptying with the lid on (round 20): Pour out and Scrape look disabled. Up to this Bin Day level a tap says why
// (and counts as a tool use); in harder levels nothing happens. It goes by the item's binDayLevel.
export const LID_HINT_MAX_LEVEL = 2;
export const lidHintFor = (item) => (item?.binDayLevel ?? 1) <= LID_HINT_MAX_LEVEL;
function stopInteractions() {
  pour.stop();
  lid.stop();
  removeLid.stop();
  fallback.stop();
  scrape.stop();
  rinse.stop();
}

const reducedMotion = () => globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;

/**
 * tools: action ids offered in this level. binEls: drop targets. scrapsBin: bin id scraps go to.
 * Callbacks: onAction(action), onNoop(action), onBin(binId), say(text),
 * onSink(text): the message while the item is over the sink ('' once it is not).
 */
export function createStation({ tools, binEls, scrapsBin, onAction, onNoop, onBin, say, onSink = () => {} }) {
  const canPour = tools.includes('pour');
  const tilt = el('div', { class: 'tilt', 'data-guide': 'bottle' });
  const itemEl = el('div', { class: 'item draggable', 'data-guide': 'item' }, tilt);
  const handle = el('div', { class: 'tilt-handle', 'aria-hidden': 'true', title: 'Turn to pour', 'data-guide': 'tilt' },
    el('span', { class: 'tilt-arrow' }, '↻'), el('span', { class: 'tilt-label' }, 'Tilt'));
  const holder = el('div', { class: 'item-holder', 'aria-hidden': 'true' }, itemEl, handle);
  const sink = canPour || tools.includes('rinse') ? el('div', { class: 'sink', 'aria-hidden': 'true', 'data-guide': 'sink', html: sinkSvg() }) : null;
  // State is shown in the drawing only, so the player has to notice it.
  // Screen-reader users can't see the drawing, so they get it as hidden text.
  const stateDesc = el('p', { class: 'sr-only state-desc' });
  const toolBtns = tools.map((a) => el('button', { class: 'btn tool', type: 'button', 'data-action': a, 'data-guide': targetOf.tool(a), onclick: () => useTool(a) }, toolLabel(a)));

  const rootEl = el('div', { class: `station${sink ? ' has-sink' : ''}` }, stateDesc, el('div', { class: 'bench' }, holder, sink));
  const toolsEl = el('div', { class: 'tools', role: 'group', 'aria-label': 'Prep tools' }, toolBtns);

  let item = null;
  let state = null;
  let docked = false;
  let busy = false;
  let buttonAction = null; // the tool button being pressed, so its finish is reported as the button

  const drag = attachDrag(itemEl, {
    targets: [sink, ...binEls].filter(Boolean),
    canStart: () => Boolean(item) && !busy,
    onDrop: (t) => (t === sink ? dock(true) : onBin(t.dataset.bin)),
  });

  function show(nextItem, nextState) {
    // Lid On and Remove Lid both show for every item (0.5.0): the player decides which applies.
    item = nextItem;
    // The item's size and place come from its class and measured drawing, once per item (not from its state).
    const lay = itemLayout(item.id);
    holder.style.setProperty('--hs', String(lay.side));
    holder.style.setProperty('--ox', String(lay.offsetX));
    holder.style.setProperty('--bp', String(lay.bottomPad));
    holder.style.setProperty('--ty', String(lay.topPad));
    holder.style.setProperty('--hw', String(lay.halfWidth));
    undock();
    render(nextState);
  }

  function render(nextState) {
    state = nextState;
    busy = false;
    const art = drawPrepItem(item, state);
    tilt.innerHTML = art.svg;
    const words = stateChips(state);
    stateDesc.textContent = words.length ? `It looks like: ${words.join(', ').toLowerCase()}.` : '';
    // The Tilt handle shows only while the item is over the sink, where tilting does something.
    handle.hidden = !(docked && sink && canPour);
    // Emptying is off while the lid is on: the buttons look disabled but still take a tap (see useTool).
    for (const b of toolBtns) {
      const off = blockedReason(state, b.dataset.action) === 'remove-lid-first';
      b.classList.toggle('is-off', off);
      if (off) b.setAttribute('aria-disabled', 'true'); else b.removeAttribute('aria-disabled');
    }
    stopInteractions();
    const rm = reducedMotion();
    if (sink && canPour) {
      // Runs for empty items too, so the handle always works; nothing flows then.
      pour.start(holder, state, () => finished('pour'), {
        tiltEl: tilt, handleEl: handle, sinkEl: sink, isDocked: () => docked,
        onFill: (f) => setFill(tilt, f), onSpill: () => say('Pour it into a sink or drain.'),
        onEmpty: () => { onNoop('pour'); say(nothingToDoText('pour')); },
        isBlocked: () => blockedReason(state, 'pour'),
        onBlocked: () => { if (lidHintFor(item)) { onNoop('pour'); say(REMOVE_LID_FIRST.pour); } },
        reducedMotion: rm,
      });
    }
    if (state.food && !blockedReason(state, 'scrape')) {
        scrape.start(holder, state, () => finished('scrape'), {
            binEl: binEls.find((b) => b.dataset.bin === scrapsBin) ?? null,
            reducedMotion: rm,
        });
    }
    if (state.dirty && sink) {
      rinse.start(holder, state, () => finished('rinse'), {
        sinkEl: sink, isDocked: () => docked, onHint: say, reducedMotion: rm,
      });
    }
    // Any lidded item (0.5.0): drag the attached lid away, or drag the loose lid back on.
    if (state.lid === true && art.cap) {
        removeLid.start(holder, state, () => finished('remove-lid'));
    }

    else if (state.lid === false && art.cap) {
        lid.start(holder, state, () => finished('lid'), {
            mode: 'attach',
            cap: art.cap,
            capSvg: art.capSvg,
            looseWidth: art.looseWidth,
            reducedMotion: rm,
            isBlocked: () => blockedReason(state, 'lid'),
            onBlocked: () => say(EMPTY_FIRST),
        });
    }
  }

  function finished(action) {
    const via = buttonAction === action ? targetOf.tool(action) : gestureTarget(action);
    buttonAction = null;
    if (action === 'pour' || action === 'rinse') setTimeout(undock, reducedMotion() ? 0 : 300);
    onAction(action);
    if (action === 'pour') emitGuide('poured', via);
    if (action === 'lid') emitGuide('lid-on', via);
  }

  // What a finished gesture is called in the guide (a button uses its own name).
  function gestureTarget(action) {
    if (action === 'pour') return 'tilt';
    if (action === 'lid') return 'cap';
    return 'item';
  }

  function useTool(action) {
    if (!item || busy || !guideAllows(targetOf.tool(action))) return;
    if (!canApply(state, action)) {
        const reason = blockedReason(state, action);
        // Harder levels: a disabled-looking button does nothing, and the tap isn't counted.
        if (reason === 'remove-lid-first' && !lidHintFor(item)) return;
        onNoop(action);

        if (reason === 'empty-first') {
            say(EMPTY_FIRST);
        } else if (reason === 'remove-lid-first') {
            say(REMOVE_LID_FIRST[action]);
        } else {
            say(nothingToDoText(action));
        }

        return;
    }
    busy = true;
    buttonAction = action;
    if (!runGesture(action)) {
      fallback.start(holder, state, () => finished(action), { action, reducedMotion: reducedMotion() });
    }
  }

  /** Button alternative for the full gestures. Returns false if there's no gesture for it here. */
  function runGesture(action) {
    if ((action === 'pour' || action === 'rinse') && sink) {
      dock(false);
      setTimeout(action === 'pour' ? pour.auto : rinse.auto, reducedMotion() ? 0 : 380);
      return true;
    }
    if (action === 'scrape' && holder.querySelector('circle.blob')) {
      scrape.auto();
      return true;
    }
    // The jar's lid is the drawing's own lid (.prep-cap); the bottle's loose lid is an HTML .cap.
    if (action === 'remove-lid' && holder.querySelector('.prep-cap')) return removeLid.auto();
    if (action === 'lid' && holder.querySelector('.cap')) return lid.auto();
    return false;
  }

  function dock(fromDrag) {
    if (!sink || docked) return;
    // The scene is one picture: the item already stands above the basin, clear of the tap and the rim (see the CSS),
    // so docking only marks it. Nothing moves, so the sink and the message never shift.
    holder.style.transform = '';
    // The Tilt handle stays below the title (the item's name, above the scene) and beside the item.
    const restRect = holder.getBoundingClientRect();
    const nameEl = rootEl.parentElement?.querySelector('.item-name');
    const nameBottom = nameEl ? nameEl.getBoundingClientRect().bottom : -Infinity;
    const dockTop = restRect.top - 68 * (restRect.width / (parseFloat(holder.style.getPropertyValue('--hs')) || 1));
    const drawnTop = dockTop + (parseFloat(holder.style.getPropertyValue('--ty')) || 0) * (restRect.width / (parseFloat(holder.style.getPropertyValue('--hs')) || 1));
    const handleTop = Math.max(drawnTop - 22, nameBottom + 6) - dockTop; // the handle's top edge
    holder.style.setProperty('--tilt-top', handleTop + 'px');
    // The Tilt handle goes above-right of the item, or above-left when the card has no room on the right (38 px wide).
    const bench = holder.parentElement.getBoundingClientRect();
    const u = bench.width / 270;
    const hw = parseFloat(holder.style.getPropertyValue('--hw')) || 0;
    const rightEdge = bench.left + (228 + hw + 4) * u + 44;
    holder.dataset.tilt = rightEdge <= rootEl.getBoundingClientRect().right - 4 ? 'right' : 'left';
    holder.classList.add('is-docked');
    docked = true;
    handle.hidden = !canPour;
    emitGuide('over-sink', fromDrag ? 'sink' : targetOf.tool(buttonAction ?? 'pour'));
    if (fromDrag) onSink(sinkMessage());
  }

  function sinkMessage() {
    if (canPour) return 'Over the sink: turn the handle or tap Pour out.';
    if (tools.includes('rinse')) return 'Over the sink: press and hold to rinse.';
    return 'Over the sink.';
  }

  function undock() {
    holder.style.transform = '';
    holder.classList.remove('is-docked');
    docked = false;
    handle.hidden = true;
    onSink('');
  }

  /** Stop all gestures (after the item is binned). */
  function freeze() {
    stopInteractions();
    for (const b of toolBtns) { b.classList.remove('is-off'); b.removeAttribute('aria-disabled'); }
    item = null;
    undock();
  }

  function destroy() {
    freeze();
    drag.stop();
  }

  return { rootEl, toolsEl, show, render, freeze, destroy };
}
