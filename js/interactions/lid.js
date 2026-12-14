// Loose lid (SPEC.md 4.2): drag the lid onto the neck, or use the button. Any
// lidded item whose lid is off has one (0.5.0). A lid comes off in remove-lid.js.

import { attachDrag } from '../drag.js';

const SNAP_PX = 24;
const SNAP_MS = 300;

let ctx = null;

export function start(itemEl, state, onDone, opts) {
  stop();
  if (!opts.cap) return;
  if (state.lid !== false) return;
  startAttachment(itemEl, onDone, opts);
}

/** The button alternative: the lid goes on. Returns false if there is no loose lid to put on. */
export function auto() {
  if (!ctx) return false;
  putOn();
  return true;
}

export function stop() {
  if (!ctx) return;
  clearTimeout(ctx.timer);
  ctx.drag?.stop();
  ctx.capEl?.remove();
  ctx.target?.remove();
  ctx = null;
}

function startAttachment(itemEl, onDone, opts) {
  const [x, y, w, h] = opts.cap;

  const neck = {
    left: `${((x + w / 2) / 120) * 100}%`,
    top: `${((y + h / 2) / 120) * 100}%`,
  };

  const capEl = document.createElement('div');
  capEl.className = 'cap draggable is-loose';
  capEl.dataset.guide = 'cap';
  capEl.setAttribute('aria-hidden', 'true');
  capEl.innerHTML = opts.capSvg;

  const svg = capEl.firstElementChild;

  if (svg) {
    // The loose cap is about the width of the neck (16 of the 120-unit canvas for the bottle), or the lid's own width.
    const looseW = opts.looseWidth || 16;
    svg.style.width = `${(itemEl.getBoundingClientRect().width * looseW) / 120}px`;
    itemEl.style.setProperty('--cw', String(looseW));
  }

  const target = document.createElement('div');
  target.className = 'neck-target';
  target.dataset.guide = 'neck';
  target.setAttribute('aria-hidden', 'true');

  Object.assign(target.style, {
    ...neck,
    width: `${SNAP_PX * 2}px`,
    height: `${SNAP_PX * 2}px`,
  });

  itemEl.append(target, capEl);

  ctx = {
    itemEl,
    capEl,
    target,
    neck,
    onDone,
    ...opts,
    timer: 0,
  };

  ctx.drag = attachDrag(capEl, {
    targets: [target],
    onDrop: putOn,
  });
}

// Put the loose lid back on: it snaps to the neck, then the mode is told.
function putOn() {
  if (ctx.isBlocked?.()) {
    ctx.onBlocked?.();
    return;
  }

  ctx.drag?.stop();
  ctx.drag = null;

  const cap = ctx.capEl;

  cap.classList.remove('is-loose', 'draggable');
  cap.classList.add('on-neck');

  Object.assign(cap.style, ctx.neck);

  ctx.timer = setTimeout(finish, ctx.reducedMotion ? 0 : SNAP_MS);
}

function finish() {
  if (!ctx) return;
  const done = ctx.onDone;
  stop();
  done();
}
