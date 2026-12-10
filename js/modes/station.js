// Prep & Sort workstation: the item (drag it to the sink or into a bin), the
// sink, a loose cap, the level's tool buttons and "Can't empty it now".
// Nothing on screen names the item's state or the step it needs: the player
// reads it from the drawing.
// It runs the interactions but never changes state: finished actions are
// reported with onAction(action), and the mode calls render() with the new state.
import { el } from '../dom.js';
import { attachDrag } from '../drag.js';
import { drawPrepItem, setFill } from '../art/prep-art.js';
import { sinkSvg } from '../art/sink.js';
import { canApply, blockedReason, needsEmptying } from '../state.js';
import { toolLabel, nothingToDoText, stateChips } from '../text.js';
import * as pour from '../interactions/pour.js';
import * as lid from '../interactions/lid.js';
import * as removeLid from '../interactions/remove-lid.js';
import * as fallback from '../interactions/fallback.js';
import * as scrape from '../interactions/scrape.js';
import * as rinse from '../interactions/rinse.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

const EMPTY_FIRST = 'Empty it first, then put the lid on.';
const REMOVE_LID_FIRST = 'Remove the lid before scraping out the food.';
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
 * Callbacks: onAction(action), onNoop(action), onBin(binId), onCantEmpty(), say(text)
 */
export function createStation({ tools, binEls, scrapsBin, onAction, onNoop, onBin, onCantEmpty, say }) {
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
  // Always shown (not only for full items), so it doesn't give the answer away.
  const cantBtn = el('button', { class: 'btn tool tool-cant', type: 'button', onclick: cantEmpty }, 'Can’t empty it now');

  const rootEl = el('div', { class: `station${sink ? ' has-sink' : ''}` }, stateDesc, el('div', { class: 'bench' }, holder, sink));
  const toolsEl = el('div', { class: 'tools', role: 'group', 'aria-label': 'Prep tools' }, toolBtns, cantBtn);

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
    const needsLidRemoval = nextItem.steps?.includes('remove-lid');

    for (const button of toolBtns) {
        const action = button.dataset.action;

        if (action === 'remove-lid') {
            button.hidden = !needsLidRemoval;
        }

        if (action === 'lid') {
            button.hidden = needsLidRemoval;
        }
    }
    item = nextItem;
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
    stopInteractions();
    const rm = reducedMotion();
    if (sink && canPour) {
      // Runs for empty items too, so the handle always works; nothing flows then.
      pour.start(holder, state, () => finished('pour'), {
        tiltEl: tilt, handleEl: handle, sinkEl: sink, isDocked: () => docked,
        onFill: (f) => setFill(tilt, f), onSpill: () => say('Pour it into a sink or drain.'),
        onEmpty: () => { onNoop('pour'); say(nothingToDoText('pour')); },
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
    const needsLidRemoval = item.steps?.includes('remove-lid');

    // Glass jar: drag the attached lid away.
    if (needsLidRemoval && state.lid === true && art.cap) {
        removeLid.start(holder, state, () => finished('remove-lid'));
    }

    // Plastic bottle: drag the loose lid onto the neck.
    else if (!needsLidRemoval && state.lid === false && art.cap) {
        lid.start(holder, state, () => finished('lid'), {
            mode: 'attach',
            cap: art.cap,
            capSvg: art.capSvg,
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

  function cantEmpty() {
    if (!item || busy) return;
    if (needsEmptying(state)) {
      onCantEmpty();
      return;
    }
    onNoop('cant-empty');
    say('There’s nothing to empty out of this one.');
  }

  function useTool(action) {
    if (!item || busy || !guideAllows(targetOf.tool(action))) return;
    if (!canApply(state, action)) {
        onNoop(action);

        const reason = blockedReason(state, action);

        if (reason === 'empty-first') {
            say(EMPTY_FIRST);
        } else if (reason === 'remove-lid-first') {
            say(REMOVE_LID_FIRST);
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
    const h = holder.getBoundingClientRect();
    const s = sink.getBoundingClientRect();
    const dx = s.left + s.width * 0.36 - (h.left + h.width / 2);
    // Docked: the item sits over the basin, below the name (the drag area is below the title).
    const dy = s.top + s.height * 0.3 - (h.top + h.height / 2);
    holder.style.transform = `translate(${dx}px, ${dy}px) scale(.8)`;
    holder.classList.add('is-docked');
    docked = true;
    handle.hidden = !canPour;
    emitGuide('over-sink', fromDrag ? 'sink' : targetOf.tool(buttonAction ?? 'pour'));
    if (!fromDrag) return;
    const ways = [canPour && 'turn it with ↻ to pour', tools.includes('rinse') && 'press and hold it to rinse'].filter(Boolean);
    say(`Over the sink. You can ${ways.join(', or ')}.`);
  }

  function undock() {
    holder.style.transform = '';
    holder.classList.remove('is-docked');
    docked = false;
    handle.hidden = true;
  }

  /** Stop all gestures (after the item is binned). */
  function freeze() {
    stopInteractions();
    item = null;
    undock();
  }

  function destroy() {
    freeze();
    drag.stop();
  }

  return { rootEl, toolsEl, show, render, freeze, destroy };
}
