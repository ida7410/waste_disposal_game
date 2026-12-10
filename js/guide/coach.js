// The coach mark (SPEC.md 15.4): a highlight around the target control, the rest of
// the screen dimmed, and a short bubble with the step's instruction. Only the targets
// work: the dimmed area blocks clicks and a tap there repeats the instruction. "Skip
// tutorial" always works and does what the intro's Skip does. The bubble never covers
// its target: it sits below or above the target, or pinned to the top or bottom.
import { el, announce } from '../dom.js';
import { onGuide, setGate } from './bus.js';
import { judge, firstOpen, gateFor } from './steps.js';
import { playGhost } from './ghost.js';

const PAD = 6; // space around a highlighted target
const GAP = 12; // space between the bubble and the target, and from the screen edges
const RETRY_MS = 50;
const MAX_RETRIES = 30;

/**
 * steps: the guide (js/tutorials/tutorial-data.js). onSkip(): the intro's Skip.
 * reducedMotion: no "Show me" animation.
 * Returns { stop() }.
 */
export function startCoach({ steps, onSkip, reducedMotion = false }) {
  const history = [];
  let index = 0;
  let timer = 0;
  let retries = 0;
  let stopped = false;
  let bubble = null;
  let ghost = null;
  const unsubscribe = onGuide(onEvent);

  const layer = el('div', { class: 'coach' });
  document.body.append(layer);
  window.addEventListener('resize', relayout);
  index = firstOpen(steps, 0, history);
  if (index >= steps.length) {
    stop();
  } else {
    showStep();
  }

  function step() {
    return steps[index];
  }

  function onEvent(ev) {
    if (stopped) return;
    history.push(ev);
    const s = step();
    if (!s) return;
    const verdict = judge(s, ev);
    if (verdict === 'done') {
      // Let the mode finish drawing its next state first.
      const at = index;
      setTimeout(() => {
        if (!stopped && index === at) advance();
      }, 0);
    } else if (verdict === 'wrong') {
      repeat();
    }
  }

  function advance() {
    clearTimeout(timer);
    index = firstOpen(steps, index + 1, history);
    if (index >= steps.length) {
      stop();
      return;
    }
    showStep();
  }

  function showStep() {
    if (stopped) return;
    clearTimeout(timer);
    const s = step();
    setGate(gateFor(s));
    const found = resolve(s.targets);
    if (s.targets.length && found.length === 0) {
      // The mode may still be drawing the control: look again shortly.
      if (retries++ < MAX_RETRIES) {
        timer = setTimeout(showStep, RETRY_MS);
        return;
      }
    }
    retries = 0;
    draw(s, found);
    announce(s.text.replace(/\*\*/g, ''));
    if (s.wait.type === 'timer') timer = setTimeout(() => { if (!stopped) advance(); }, s.wait.ms);
  }

  function resolve(names) {
    return names
      .map((n) => document.querySelector(`[data-guide="${n}"]`))
      .filter((e) => e && e.getClientRects().length > 0);
  }

  function relayout() {
    if (!stopped && step()) draw(step(), resolve(step().targets));
  }

  function draw(s, found) {
    ghost?.stop();
    ghost = null;
    const holes = found.map((e) => pad(e.getBoundingClientRect()));
    layer.replaceChildren(...blockers(holes, repeat), ...holes.map(ring));
    bubble = bubbleFor(s, found);
    layer.append(bubble);
    place(bubble, holes);
    for (const e of found) {
      if (typeof e.focus === 'function' && e.tabIndex >= 0) {
        e.focus({ preventScroll: true });
        break;
      }
    }
  }

  function bubbleFor(s, found) {
    const text = el('p', { class: 'coach-text', role: 'status', 'aria-live': 'polite' }, ...richText(s.text));
    const actions = [];
    if (s.showMe) {
      actions.push(el('button', {
        class: 'btn btn-small', type: 'button', onclick: () => showMe(s, found),
      }, 'Show me'));
    }
    actions.push(el('button', { class: 'btn btn-small btn-ghost', type: 'button', onclick: skip }, 'Skip tutorial'));
    return el('div', { class: 'coach-bubble', role: 'group', 'aria-label': 'Tutorial step' }, text, el('div', { class: 'actions' }, ...actions));
  }

  function showMe(s, found) {
    if (reducedMotion) return;
    ghost?.stop();
    const from = found.find((e) => e.dataset.guide === s.showMe.from) ?? found[0];
    const to = s.showMe.to ? resolve([s.showMe.to])[0] ?? null : null;
    ghost = playGhost({ kind: s.showMe.kind, from, to, reduced: reducedMotion });
  }

  // A tap on the dimmed area (or a wrong tap) says the instruction again.
  function repeat() {
    if (stopped || !step()) return;
    announce(step().text.replace(/\*\*/g, ''));
    bubble?.classList.add('is-repeat');
    setTimeout(() => bubble?.classList.remove('is-repeat'), 300);
  }

  function skip() {
    stop();
    onSkip?.();
  }

  function stop() {
    if (stopped) return;
    stopped = true;
    clearTimeout(timer);
    setGate(null);
    unsubscribe();
    window.removeEventListener('resize', relayout);
    ghost?.stop();
    ghost = null;
    layer.remove();
  }

  return { stop };
}

function pad(r) {
  return { left: Math.max(0, r.left - PAD), top: Math.max(0, r.top - PAD), right: Math.min(innerWidth, r.right + PAD), bottom: Math.min(innerHeight, r.bottom + PAD) };
}

function ring(h) {
  return el('div', {
    class: 'coach-ring',
    style: { left: `${h.left}px`, top: `${h.top}px`, width: `${h.right - h.left}px`, height: `${h.bottom - h.top}px` },
  });
}

// Dims everything except the holes: a grid of blocking cells over the rest of the screen.
// A tap on a dimmed cell calls onTap (the instruction is said again).
function blockers(holes, onTap) {
  const xs = edges(innerWidth, holes.flatMap((h) => [h.left, h.right]));
  const ys = edges(innerHeight, holes.flatMap((h) => [h.top, h.bottom]));
  const cells = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (holes.some((h) => cx > h.left && cx < h.right && cy > h.top && cy < h.bottom)) continue;
      cells.push(el('div', {
        class: 'coach-block',
        style: { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` },
        onclick: onTap,
      }));
    }
  }
  return cells;
}

// The sorted, de-duplicated edges of the screen and the holes, kept on the screen.
function edges(limit, values) {
  const clamped = [0, limit, ...values].map((v) => Math.min(Math.max(Math.round(v), 0), limit));
  return [...new Set(clamped)].sort((a, b) => a - b);
}

// Places the bubble so it never covers a target: below, above, pinned bottom, then pinned top.
function place(node, holes) {
  const vw = innerWidth;
  const vh = innerHeight;
  const w = Math.min(340, vw - GAP * 2);
  node.style.width = `${w}px`;
  node.style.left = `${Math.max(GAP, (vw - w) / 2)}px`;
  const h = node.offsetHeight;
  const union = holes.length
    ? { top: Math.min(...holes.map((x) => x.top)), bottom: Math.max(...holes.map((x) => x.bottom)) }
    : null;
  const overlaps = (top) => union && top < union.bottom + GAP && top + h > union.top - GAP;
  const options = [
    ['below', union ? union.bottom + GAP : GAP],
    ['above', union ? union.top - h - GAP : GAP],
    ['bottom', vh - h - GAP],
    ['top', GAP],
  ];
  for (const [name, top] of options) {
    if (top < 0 || top + h > vh) continue;
    if (overlaps(top)) continue;
    node.style.top = `${top}px`;
    node.dataset.placement = name;
    return;
  }
  node.style.top = `${Math.max(GAP, vh - h - GAP)}px`;
  node.dataset.placement = 'bottom';
}

// **bold** in a step's text becomes <strong>; everything else is plain text.
function richText(s) {
  return s.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? el('strong', {}, part) : part));
}
