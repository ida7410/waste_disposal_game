// Drag-to-target with Pointer Events: one code path for touch, mouse and pen.
// A press that barely moves counts as a tap. Give the element the
// `draggable` class (touch-action: none) so the page doesn't scroll while dragging.
// Used by Prep & Sort (the item, the loose lid) and by the jar-lid removal.
//
// Options (all optional):
//   targets          elements to drop on (a disabled one is skipped)
//   canStart()       return false to ignore a press
//   onStart()        a press has started a drag
//   onTap()          the pointer went up without moving
//   onDrop(target)   released over a target
//   onMove(dx, dy)   while dragging: the caller moves the element (e.g. an SVG part);
//                    by default the element gets a CSS translate
//   onRelease({ dx, dy, moved, cancelled })   every press ends here, after the reset;
//                    use it to keep or undo a move
//   slop             px the pointer may move and still count as a tap (default 8)
//   stopPropagation  keep pointer events from reaching a parent drag

const TAP_SLOP = 8;

export function attachDrag(el, {
  targets = [], canStart = () => true, onStart, onTap, onDrop, onMove, onRelease,
  slop = TAP_SLOP, stopPropagation = false,
}) {
  let d = null;

  function hit(x, y) {
    return targets.find((t) => {
      if (t.disabled) return false;
      const r = t.getBoundingClientRect();
      return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
    }) ?? null;
  }

  function setOver(target) {
    if (target === d.over) return;
    d.over?.classList.remove('is-target');
    target?.classList.add('is-target');
    d.over = target;
  }

  function down(e) {
    if (d || !canStart() || (e.pointerType === 'mouse' && e.button !== 0)) return;
    e.preventDefault();
    if (stopPropagation) e.stopPropagation();
    el.setPointerCapture(e.pointerId);
    d = { id: e.pointerId, x0: e.clientX, y0: e.clientY, moved: false, over: null, dx: 0, dy: 0 };
    onStart?.();
  }

  function move(e) {
    if (!d || e.pointerId !== d.id) return;
    if (stopPropagation) e.stopPropagation();
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    d.dx = dx;
    d.dy = dy;
    if (!d.moved && Math.hypot(dx, dy) < slop) return;
    if (!d.moved) {
      d.moved = true;
      el.classList.add('is-dragging');
    }
    if (onMove) onMove(dx, dy);
    else el.style.transform = `translate(${dx}px, ${dy}px)`;
    setOver(hit(e.clientX, e.clientY));
  }

  function up(e) {
    if (!d || e.pointerId !== d.id) return;
    if (stopPropagation) e.stopPropagation();
    const { moved, over } = d;
    const dx = e.clientX - d.x0;
    const dy = e.clientY - d.y0;
    // After a successful drop, snap home instantly instead of gliding back over the feedback.
    reset({ snap: Boolean(over) });
    onRelease?.({ dx, dy, moved, cancelled: false });
    if (!moved) onTap?.();
    else if (over) onDrop?.(over);
  }

  function cancel() {
    if (!d) return;
    const { moved, dx, dy } = d;
    reset();
    onRelease?.({ dx, dy, moved, cancelled: true });
  }

  function reset({ snap = false } = {}) {
    if (!d) return;
    d.over?.classList.remove('is-target');
    d = null;
    if (snap) el.style.transition = 'none';
    el.style.transform = '';
    el.classList.remove('is-dragging');
    // Bring transitions back once the jump has been painted.
    if (snap) requestAnimationFrame(() => { el.style.transition = ''; });
  }

  el.addEventListener('pointerdown', down);
  el.addEventListener('pointermove', move);
  el.addEventListener('pointerup', up);
  el.addEventListener('pointercancel', cancel);

  return {
    stop() {
      reset();
      el.removeEventListener('pointerdown', down);
      el.removeEventListener('pointermove', move);
      el.removeEventListener('pointerup', up);
      el.removeEventListener('pointercancel', cancel);
    },
  };
}
