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
export function playGhost({ kind, from, to = null, around = null, reduced = false }) {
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
  let frames;
  if (kind === 'arc' && around) {
    // Round the bottle: from the handle, through a turn of ~115 degrees around the bottle's centre.
    const c = centre(around);
    const r = Math.hypot(a.x - c.x, a.y - c.y);
    const a0 = Math.atan2(a.y - c.y, a.x - c.x);
    frames = [];
    for (let i = 0; i <= 12; i++) {
      const t = a0 + (i / 12) * (115 * Math.PI) / 180;
      const x = c.x + r * Math.cos(t) - a.x;
      const y = c.y + r * Math.sin(t) - a.y;
      frames.push({ transform: `translate(calc(-50% + ${x.toFixed(1)}px), calc(-50% + ${y.toFixed(1)}px))` });
    }
  } else {
    frames = kind === 'tilt'
      ? [{ transform: `${base} rotate(0deg)` }, { transform: `${base} rotate(-100deg)` }, { transform: `${base} rotate(0deg)` }]
      : [{ transform: base }, { transform: `translate(calc(-50% + ${b.x - a.x}px), calc(-50% + ${b.y - a.y}px))` }];
  }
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
