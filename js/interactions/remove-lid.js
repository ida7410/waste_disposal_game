// Jar lid removal (glass jar, SPEC.md 4.2): drag the lid off the jar. The lid is
// the actual SVG drawn on the jar (.prep-cap), moved in the drawing's own
// 120 x 120 units. Letting go after REMOVE_DISTANCE px takes it off; less puts it back.
import { attachDrag } from '../drag.js';

const REMOVE_DISTANCE = 18;

let ctx = null;

/** itemEl: the workstation holder that contains the jar drawing. */
export function start(itemEl, state, onDone) {
  stop();
  if (state.lid !== true) return;

  const cap = itemEl.querySelector('.prep-cap');
  const svg = cap?.ownerSVGElement;
  if (!cap || !svg) {
    console.warn('Could not find the jar lid (.prep-cap) to remove.');
    return;
  }

  ctx = { cap, svg, originalTransform: cap.getAttribute('transform'), onDone, completed: false, drag: null };

  // The lid must receive pointer events instead of starting the jar drag.
  cap.style.pointerEvents = 'all';
  cap.style.touchAction = 'none';
  cap.style.cursor = 'grab';

  ctx.drag = attachDrag(cap, {
    slop: 0, // any movement moves the lid
    stopPropagation: true,
    onStart: () => { cap.style.cursor = 'grabbing'; },
    onMove: (dx, dy) => {
      // Screen pixels to the drawing's 120 x 120 units.
      const rect = svg.getBoundingClientRect();
      const x = (dx * 120) / Math.max(rect.width, 1);
      const y = (dy * 120) / Math.max(rect.height, 1);
      cap.setAttribute('transform', `translate(${x} ${y})`);
    },
    onRelease: ({ dx, dy, cancelled }) => {
      if (!cancelled && Math.hypot(dx, dy) >= REMOVE_DISTANCE) {
        ctx.completed = true;
        finish();
        return;
      }
      restore();
      cap.style.cursor = 'grab';
    },
  });
}

/** The button alternative: the lid comes off, the same as a drag that lets go. Returns false if there is no jar lid to take off. */
export function auto() {
  if (!ctx) return false;
  ctx.completed = true;
  finish();
  return true;
}

export function stop() {
  if (!ctx) return;
  ctx.drag?.stop();
  // Cancelled before the lid came off: put it back where it was.
  if (!ctx.completed) restore();
  ctx.cap.style.cursor = '';
  ctx.cap.style.touchAction = '';
  ctx.cap.style.pointerEvents = '';
  ctx = null;
}

function restore() {
  if (ctx.originalTransform === null) ctx.cap.removeAttribute('transform');
  else ctx.cap.setAttribute('transform', ctx.originalTransform);
}

function finish() {
  if (!ctx) return;
  const done = ctx.onDone;
  stop();
  done();
}
