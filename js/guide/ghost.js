// The "Show me" ghost finger (SPEC.md 15.4): a finger drawn in code that plays a
// drag or a tilt once over the screen. Off under reduced motion. DOM only.
const DURATION_MS = 1400;

function centre(el) {
  const r = el.getBoundingClientRect();
  return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
}

/**
 * kind: 'drag' (from one element to another) or 'tilt' (a turn around `from`).
 * Returns { stop() }, or null when nothing plays (reduced motion, or no animation support).
 */
export function playGhost({ kind, from, to = null, reduced = false }) {
  if (reduced || !from || typeof document.body.animate !== 'function') return null;
  const a = centre(from);
  const b = to ? centre(to) : a;
  const ghost = document.createElement('div');
  ghost.className = 'coach-ghost';
  ghost.setAttribute('aria-hidden', 'true');
  ghost.style.left = `${a.x}px`;
  ghost.style.top = `${a.y}px`;
  document.body.append(ghost);
  const base = 'translate(-50%, -50%)';
  const frames = kind === 'tilt'
    ? [{ transform: `${base} rotate(0deg)` }, { transform: `${base} rotate(-100deg)` }, { transform: `${base} rotate(0deg)` }]
    : [{ transform: base }, { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px))` }];
  const anim = ghost.animate(frames, { duration: DURATION_MS, easing: 'ease-in-out', fill: 'forwards' });
  const remove = () => ghost.remove();
  anim.onfinish = remove;
  return {
    stop() {
      anim.cancel();
      remove();
    },
  };
}
