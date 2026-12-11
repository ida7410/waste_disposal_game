// The coach mark (SPEC.md 15.4): a glow on each target (drawn on the control itself, so it can't drift from it),
// the rest of the page dimmed, and a bubble with the step, Back / Next and Skip.
// Only the targets work. "Skip tutorial" always works and does what the intro's Skip does.
// The dim is drawn in page coordinates, so it scrolls with the page natively (no re-drawing while the player scrolls;
// round 10, iOS). The coach scrolls the page only when a step opens, never on the player's scroll or a resize
// (on iOS a scroll hides the toolbars, which is a resize: scrolling there pulled the page back up).
// The bubble never covers its target or the question or item: it sits below or above the
// target, or pinned to the bottom (with room made under the screen and the page scrolled
// so the target and the question or item sit above it), or pinned to the top.
// Targets can move (a bottle tilts while it pours): the dim follows them.
import { el, announce } from '../dom.js';
import { onGuide, setGate } from './bus.js';
import { judge, firstOpen, gateFor, fillLabel, isInfo } from './steps.js';
import { playGhost } from './ghost.js';

const PAD = 6; // space around a highlighted target
const GAP = 12; // space between the bubble and the target, and from the screen edges
const RETRY_MS = 50;
const MAX_RETRIES = 30;
const MAX_PINNED_SCROLLS = 2; // per step: lifting the question and target above a pinned bubble
const MAX_ARRANGE = 6; // per step: placing again after a scroll
const ROOM_PX = 240; // room under the screen for a pinned bubble: fixed, so the page never changes height with it
const WATCH_MS = 100; // how often the targets are checked (layout can settle after the page opens, a bottle tilts)
// Changes smaller than this (in px) do not move the coach (round 8: no jitter from the iOS toolbars).
const MIN_CHANGE = 2;
const TARGET_CLASS = 'coach-target';

// The height the bubble is placed in: the layout viewport (position: fixed is drawn against it on iOS, so the coach
// never uses visualViewport offsets).
function viewportH() {
  return innerHeight;
}

/**
 * steps: the guide (js/tutorials/tutorial-data.js). onSkip(): the intro's Skip.
 * reducedMotion: no "Show me" animation. root: the mode's screen (scrolled for a pinned bubble).
 * Returns { stop() }.
 */
export function startCoach({ steps, onSkip, reducedMotion = false, root = document.body }) {
  const history = []; // guide events so far
  const shown = []; // the steps opened so far, in order (Back walks this list)
  let view = 0; // the position in `shown` the bubble shows; shown.length - 1 is the open step
  let index = 0;
  let timer = 0;
  let retries = 0;
  let stopped = false;
  let watchTimer = 0;
  let watchKey = '';
  let pinnedScrolls = 0; // pinned scrolls made for the open step (at most MAX_PINNED_SCROLLS)
  let bubble = null;
  let shortText = false; // the one-line text, for a last step whose full text would cover the result
  let lineMode = false; // a single row at the top, when the result card needs the rest of the screen
  let currentText = '';
  let ghost = null;
  let marked = [];
  const unsubscribe = onGuide(onEvent);
  const layer = el('div', { class: 'coach' });
  document.body.append(layer);
  // The stage is anchored to the top during a guide, so room made for a pinned bubble can't move it.
  // The room is a spacer after the screen: its height adds to the page's scrollable height.
  const screen = root.firstElementChild;
  screen?.classList.add('coach-on');
  const room = el('div', { class: 'coach-room', 'aria-hidden': 'true', style: { height: `${ROOM_PX}px` } });
  root.append(room);
  // Resizes (the iOS toolbars, rotation) are batched into one frame and ignored when they are tiny (round 8).
  // A resize re-places the bubble but never scrolls (round 10).
  let lastSize = { w: innerWidth, h: viewportH() };
  let frame = 0;
  const onViewport = () => {
    if (stopped || frame) return;
    if (Math.abs(innerWidth - lastSize.w) < MIN_CHANGE && Math.abs(viewportH() - lastSize.h) < MIN_CHANGE) return;
    frame = requestAnimationFrame(() => {
      frame = 0;
      lastSize = { w: innerWidth, h: viewportH() };
      watchKey = '';
      redraw();
    });
  };
  window.addEventListener('resize', onViewport);
  // The player's own scroll: the dim scrolls with the page by itself; only the (fixed) bubble is placed again.
  let scrollFrame = 0;
  const onScroll = () => {
    if (stopped || scrollFrame) return;
    scrollFrame = requestAnimationFrame(() => {
      scrollFrame = 0;
      redraw();
    });
  };
  window.addEventListener('scroll', onScroll, { passive: true });
  // Taps are judged by element, not by where they land (round 9): only the step's targets, the bubble and Back act.
  document.addEventListener('pointerdown', guardPointer, true);
  document.addEventListener('click', guardClick, true);

  index = firstOpen(steps, 0, history);
  if (index >= steps.length) stop();
  else showStep();

  function step() {
    return steps[index];
  }
  // Looking back at an earlier step (Back): nothing on the page acts, the bubble shows that step's text.
  function reviewing() {
    return view < shown.length - 1;
  }
  function viewed() {
    return reviewing() ? steps[shown[view]] : step();
  }

  function onEvent(ev) {
    if (stopped) return;
    history.push(ev);
    const s = step();
    if (!s || reviewing()) return;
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
    if (shown.at(-1) !== index) shown.push(index);
    view = shown.length - 1;
    setGate(gateFor(s));
    const found = resolve(s.targets);
    if (s.targets.length && found.length === 0 && retries++ < MAX_RETRIES) {
      // The mode may still be drawing the control: look again shortly.
      timer = setTimeout(showStep, RETRY_MS);
      return;
    }
    retries = 0;
    ghost?.stop();
    ghost = null;
    pinnedScrolls = 0;
    shortText = false;
    lineMode = false;
    bubble = bubbleFor(s, found);
    arrange(s, found, 0, true);
    watchKey = '';
    announce(currentText.replace(/\*\*/g, ''));
    if (s.wait.type === 'timer') timer = setTimeout(() => { if (!stopped && !reviewing()) advance(); }, s.wait.ms);
    if (isInfo(s)) focusNext();
  }

  // Back: the bubble shows the step before (its text only; nothing on the page acts while looking back).
  function goBack() {
    if (stopped || view === 0) return;
    view -= 1;
    showReview();
  }

  // Next: forward through steps already seen; on the open step, Next only moves on from a "read this" step.
  function goNext() {
    if (stopped) return;
    if (reviewing()) {
      view += 1;
      if (reviewing()) showReview();
      else showStep();
      return;
    }
    const s = step();
    if (s && (isInfo(s) || s.wait.type === 'timer')) advance();
  }

  function showReview() {
    const s = viewed();
    setGate(() => false);
    ghost?.stop();
    ghost = null;
    shortText = false;
    lineMode = false;
    bubble = bubbleFor(s, []);
    arrange(s, [], 0, false);
    watchKey = '';
    announce(currentText.replace(/\*\*/g, ''));
    bubble.querySelector('.coach-back')?.focus({ preventScroll: true });
  }

  // Draws the dim around the holes, in page coordinates, and the glow on the targets. Returns the holes in viewport
  // coordinates (for placing the bubble).
  function draw(found) {
    layer.style.width = '0px';
    layer.style.height = '0px';
    const docW = document.documentElement.clientWidth; // the screen width: the dim never makes the page wider
    const docH = Math.max(document.documentElement.scrollHeight, viewportH());
    layer.style.width = `${docW}px`;
    layer.style.height = `${docH}px`;
    const base = layer.getBoundingClientRect();
    const holes = found.map((e) => pad(e.getBoundingClientRect()));
    const pageHoles = holes.map((h) => ({ left: h.left - base.left, right: h.right - base.left, top: h.top - base.top, bottom: h.bottom - base.top }));
    mark(found);
    layer.replaceChildren(...blockers(pageHoles, docW, docH), bubble);
    return holes;
  }

  function mark(found) {
    for (const e of marked) if (!found.includes(e)) e.classList.remove(TARGET_CLASS);
    for (const e of found) e.classList.add(TARGET_CLASS);
    marked = found;
  }

  // Places the layer: may scroll the page (only when a step opens), then places again from the new positions.
  function arrange(s, found, depth, mayScroll) {
    const holes = draw(found);
    // The one-row bubble's scroll is the last resort, so it is not budgeted.
    const allow = mayScroll && (lineMode || pinnedScrolls < MAX_PINNED_SCROLLS);
    const keep = keepFor(s);
    const moved = place(bubble, holes, keep, screen, allow);
    if (moved === 'pinned' && !lineMode) pinnedScrolls += 1;
    if (moved && depth < MAX_ARRANGE) {
      arrange(s, reviewing() ? [] : resolve(s.targets), depth + 1, mayScroll);
      return;
    }
    // Still over the question, the item, the result card or a target: the one-line text,
    // then the one-line row at the top (the page is scrolled so the result card sits below it).
    // The one-row bubble is only for the last step (the result card and its Finish button need the screen).
    const lastStep = s.targets.includes('next');
    if (mayScroll && lastStep && (!clearOf(bubble, [...holes, ...keep]) || resultCut()) && depth < MAX_ARRANGE) {
      if (!shortText) {
        shortText = true;
        bubble = bubbleFor(s, found);
        arrange(s, found, depth + 1, mayScroll);
        return;
      }
      if (!lineMode) {
        lineMode = true;
        bubble = bubbleFor(s, found);
        arrange(s, found, depth + 1, mayScroll);
        return;
      }
    }
    if (mayScroll && !isInfo(s)) focusTarget(found);
  }

  // Every WATCH_MS: if a target moved on the page, the dim and the bubble follow it (no scrolling).
  function watch() {
    if (stopped) return;
    const s = viewed();
    if (!s) return;
    const found = reviewing() ? [] : resolve(s.targets);
    const key = found.map((e) => pageKey(e.getBoundingClientRect())).join('|') + `|${document.documentElement.scrollHeight}`;
    if (key !== watchKey) {
      watchKey = key;
      redraw(found);
    }
  }

  // Places again without scrolling (the player's scroll, a resize, a moving target).
  function redraw(found) {
    if (stopped || !bubble) return;
    const s = viewed();
    if (!s) return;
    const f = found ?? (reviewing() ? [] : resolve(s.targets));
    const holes = draw(f);
    place(bubble, holes, keepFor(s), screen, false);
  }

  // What the bubble must not cover: the question or item and the drop zones; a read-this step (or looking back)
  // keeps only its own targets clear, so on a short screen it may sit over the rest.
  function keepFor(s) {
    return reviewing() || isInfo(s) ? [] : keepRects(root);
  }

  function resolve(names) {
    return names
      .map((n) => document.querySelector(`[data-guide="${n}"]`))
      .filter((e) => e && e.getClientRects().length > 0);
  }

  function focusTarget(found) {
    for (const e of found) {
      if (typeof e.focus === 'function' && e.tabIndex >= 0) {
        e.focus({ preventScroll: true });
        return;
      }
    }
  }

  function focusNext() {
    bubble?.querySelector('.coach-next')?.focus({ preventScroll: true });
  }

  function bubbleFor(s, found) {
    const looking = reviewing();
    // {label} is the control's own label (e.g. "Finish tutorial"), read from the control.
    const raw = fillLabel(shortText && s.short ? s.short : s.text, looking ? 'Next' : labelOf(found));
    currentText = raw;
    const text = el('p', { class: 'coach-text', role: 'status', 'aria-live': 'polite' }, ...richText(raw));
    const cls = lineMode ? 'coach-bubble is-line' : 'coach-bubble';
    const pos = shown[view] + 1; // the step's own number (a step already done by an earlier tap is skipped)
    const canNext = looking || isInfo(s) || s.wait.type === 'timer';
    const back = el('button', {
      class: 'btn btn-small btn-ghost coach-back', type: 'button', onclick: goBack, disabled: view === 0, 'aria-label': 'Previous tip',
    }, '‹ Back');
    const next = el('button', {
      class: `btn btn-small coach-next${canNext ? ' btn-primary' : ' btn-ghost'}`, type: 'button', onclick: goNext, disabled: !canNext,
      'aria-label': 'Next tip',
    }, 'Next ›');
    const count = el('span', { class: 'coach-count', 'aria-hidden': 'true' }, `${pos} of ${steps.length}`);
    const skipBtn = el('button', { class: 'btn btn-small btn-ghost coach-skip', type: 'button', onclick: skip }, 'Skip tutorial');
    const extras = [];
    if (s.showMe && !looking) {
      extras.push(el('button', {
        class: 'btn btn-small', type: 'button', onclick: () => showMe(s),
      }, 'Show me'));
    }
    if (lineMode) {
      return el('div', { class: cls, role: 'group', 'aria-label': 'Tutorial step' }, text,
        el('div', { class: 'actions' }, back, ...(canNext ? [next] : []), skipBtn));
    }
    return el('div', { class: cls, role: 'group', 'aria-label': 'Tutorial step' },
      looking ? el('p', { class: 'coach-done' }, 'Done ✓') : null,
      text,
      el('div', { class: 'coach-nav' }, back, count, next),
      el('div', { class: 'actions' }, ...extras, skipBtn));
  }

  function showMe(s) {
    if (reducedMotion) return;
    ghost?.stop();
    const from = resolve([s.showMe.from])[0] ?? null;
    const to = s.showMe.to ? resolve([s.showMe.to])[0] ?? null : null;
    const around = s.showMe.around ? resolve([s.showMe.around])[0] ?? null : null;
    ghost = playGhost({ kind: s.showMe.kind, from, to, around, reduced: reducedMotion });
  }

  // Whether a tap's target may act: the bubble and its buttons, the band's Back arrow (it leaves the tutorial without
  // marking it seen), and the open step's own targets (the data-guide element the tap is in). Everything else is
  // ignored. While looking back at an earlier step, nothing on the page acts.
  function allowed(target) {
    if (!(target instanceof Element)) return true;
    if (target.closest('.coach-bubble')) return true;
    if (target.closest('.band .iconbtn')) return true;
    if (reviewing()) return false;
    const s = step();
    const g = target.closest('[data-guide]');
    return Boolean(s && s.wait.type === 'event' && g && s.targets.includes(g.dataset.guide));
  }
  // A pointer that is not allowed never reaches the control under it (no hit-testing by coordinates: the element decides).
  // Scrolling is not a click, so the page still scrolls.
  function guardPointer(e) {
    if (stopped || allowed(e.target)) return;
    e.stopPropagation();
  }
  function guardClick(e) {
    if (stopped || allowed(e.target)) return;
    e.preventDefault();
    e.stopPropagation();
    repeat();
  }

  // A tap on the dimmed area (or a wrong tap) says the instruction again.
  function repeat() {
    if (stopped || !step()) return;
    announce(currentText.replace(/\*\*/g, ''));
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
    clearInterval(watchTimer);
    setGate(null);
    unsubscribe();
    window.removeEventListener('resize', onViewport);
    window.removeEventListener('scroll', onScroll);
    document.removeEventListener('pointerdown', guardPointer, true);
    document.removeEventListener('click', guardClick, true);
    if (frame) cancelAnimationFrame(frame);
    if (scrollFrame) cancelAnimationFrame(scrollFrame);
    ghost?.stop();
    ghost = null;
    mark([]);
    room.remove();
    screen?.classList.remove('coach-on');
    layer.remove();
  }

  watchTimer = setInterval(watch, WATCH_MS);
  return { stop };
}

// The label of the control a step waits for: its own text, read from the element.
function labelOf(found) {
  return found.find((e) => e.tagName === 'BUTTON')?.textContent.trim() || 'Next';
}

// The result card must be fully on screen: a card cut off the top or bottom is not allowed.
function resultCut() {
  const card = document.querySelector('.feedback');
  if (!card || card.getClientRects().length === 0) return false;
  const r = card.getBoundingClientRect();
  return r.top < 0 || r.bottom > viewportH();
}

// Whether a rectangle (the bubble) clears every rectangle in the list.
function clearOf(node, rects) {
  const b = node.getBoundingClientRect();
  return rects.every((r) => b.bottom <= r.top || b.top >= r.bottom || b.right <= r.left || b.left >= r.right);
}

// A target's place on the page (not on the screen), so the player's own scroll is not a "move".
function pageKey(r) {
  return [r.left + scrollX, r.top + scrollY, r.width, r.height].map((v) => Math.round(v)).join(',');
}

function pad(r) {
  // Not clamped: a target above the screen must still be seen as above it (see place()).
  return { left: r.left - PAD, top: r.top - PAD, right: r.right + PAD, bottom: r.bottom + PAD };
}

// Dims everything except the holes: a grid of cells over the rest of the page (page coordinates, so they scroll with
// it). Visual only: they never take a tap.
function blockers(holes, w, h) {
  const xs = edges(w, holes.flatMap((r) => [r.left, r.right]));
  const ys = edges(h, holes.flatMap((r) => [r.top, r.bottom]));
  const cells = [];
  for (let i = 0; i < xs.length - 1; i++) {
    for (let j = 0; j < ys.length - 1; j++) {
      const [x0, x1, y0, y1] = [xs[i], xs[i + 1], ys[j], ys[j + 1]];
      const cx = (x0 + x1) / 2;
      const cy = (y0 + y1) / 2;
      if (holes.some((h) => cx > h.left && cx < h.right && cy > h.top && cy < h.bottom)) continue;
      // Visual only (round 9): the dim never takes a tap; guardClick decides what a tap does.
      cells.push(el('div', {
        class: 'coach-block',
        style: { left: `${x0}px`, top: `${y0}px`, width: `${x1 - x0}px`, height: `${y1 - y0}px` },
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

// The question or item (what the player is looking at) must stay above a pinned bubble too.
function keepRects(root) {
  // The question or item, and the drop zones (the sink, the neck), stay clear too.
  return [...root.querySelectorAll('.question, .ask-item, .item-name, .item, .station, .sink, .neck-target, .feedback, [data-guide="next"]')]
    .filter((e) => e.getClientRects().length > 0)
    .map((e) => e.getBoundingClientRect());
}

// The one-row bubble at the top. The result card (the feedback) is scrolled to sit below it.
// The Finish button (the target) must stay on screen even when the card is taller than the screen.
function placeLine(node, screen, allowScroll) {
  node.style.top = `${GAP / 2}px`;
  node.dataset.placement = 'line';
  const bottom = node.getBoundingClientRect().bottom;
  const card = document.querySelector('.feedback');
  const next = document.querySelector('[data-guide="next"]');
  if (!allowScroll || !card || !screen) return null;
  const want = card.getBoundingClientRect().top - (bottom + GAP / 2); // card just under the row (may scroll up)
  const nextBottom = next ? next.getBoundingClientRect().bottom - want : 0;
  const extra = next ? Math.max(0, nextBottom - (viewportH() - GAP / 2)) : 0; // Finish fully on screen
  const scroll = Math.round(want + extra);
  if (Math.abs(scroll) < 1) return null;
  window.scrollBy(0, scroll);
  return 'pinned';
}

/**
 * Places the bubble so it never covers a target or the question or item: below, above,
 * pinned to the bottom, or pinned to the top. Pinned to the bottom it leaves room under
 * the screen and, when allowed, scrolls so the target and the question or item sit above
 * the bubble (never scrolling the target off the top). A target above the top of the
 * screen is brought back down into view first. Returns 'top' (scrolled back to the top
 * of a target), 'pinned' (scrolled for a pinned bubble), or null.
 */
function place(node, holes, keep, screen, allowScroll) {
  const vw = innerWidth;
  const vh = viewportH();
  // A sticky bottom sheet (Bin Day's tray at short heights) covers what is under it: the visible area ends at its top.
  const sheet = document.querySelector('.screen.prep > .sheet');
  const visibleBottom = sheet && getComputedStyle(sheet).position === 'sticky' ? Math.min(vh, sheet.getBoundingClientRect().top) : vh;
  const w = Math.min(340, vw - GAP * 2);
  node.style.width = `${w}px`;
  node.style.left = `${Math.max(GAP, (vw - w) / 2)}px`;
  node.classList.remove('is-pinned');
  if (node.classList.contains('is-line')) return placeLine(node, screen, allowScroll);
  let h = node.offsetHeight;
  const avoid = [...holes, ...keep];
  const hits = (top) => avoid.some((r) => top < r.bottom + GAP && top + h > r.top - GAP);
  const under = holes.length ? Math.max(...holes.map((r) => r.bottom)) : null;
  const over = holes.length ? Math.min(...holes.map((r) => r.top)) : null;
  const pinnedBottom = vh - h - GAP; // the normal height; re-measured when pinned
  const tries = [
    ['below', under === null ? null : under + GAP],
    ['above', over === null ? null : over - h - GAP],
    ['bottom', pinnedBottom],
    ['top', GAP],
  ];
  // When the targets cannot all be seen at once, the first one (the step's main control) decides the scroll.
  const span = holes.length ? Math.max(...holes.map((r) => r.bottom)) - Math.min(...holes.map((r) => r.top)) : 0;
  const focus = span > visibleBottom - GAP * 2 ? holes.slice(0, 1) : holes;
  // A target cut off at the bottom (the bins sit below the fold at 300x420) is scrolled up into view.
  if (allowScroll && screen && focus.length) {
    const lowest = Math.max(...focus.map((r) => r.bottom));
    if (lowest > visibleBottom - GAP / 2) {
      const before = window.scrollY;
      window.scrollBy(0, lowest - (visibleBottom - GAP));
      if (window.scrollY !== before) return 'top';
    }
  }
  // A target above the top of the screen (the page scrolled, or a docked bottle rose) comes back first.
  if (allowScroll && screen && focus.length && window.scrollY > 0) {
    const top = Math.min(...focus.map((r) => r.top));
    if (top < GAP) {
      const before = window.scrollY;
      window.scrollBy(0, top - GAP);
      if (window.scrollY !== before) return 'top';
    }
  }
  for (const [name, top] of tries) {
    if (top === null || top < 0 || top + h > vh) continue;
    if (hits(top)) continue;
    node.style.top = `${top}px`;
    node.dataset.placement = name;
    return null;
  }
  // Nowhere clear: pinned to the bottom, with room made under the screen for it.
  // The compact (pinned) bubble is the one measured for this.
  node.classList.add('is-pinned');
  h = node.offsetHeight;
  node.style.top = `${Math.max(GAP, vh - h - GAP)}px`;
  node.dataset.placement = 'bottom';
  if (!allowScroll || !holes.length || !screen) return null;
  // Lift what matters above the bubble, but never scroll the target off the top.
  const targetTop = Math.min(...focus.map((r) => r.top));
  const limit = vh - h - GAP;
  const bottom = Math.max(...avoid.map((r) => r.bottom));
  const targetBottom = Math.max(...focus.map((r) => r.bottom));
  const scroll = Math.min(Math.max(bottom - limit, targetBottom - limit), Math.max(0, targetTop - GAP));
  if (scroll <= 0) return null;
  window.scrollBy(0, scroll);
  return 'pinned';
}

// **bold** in a step's text becomes <strong>; everything else is plain text.
function richText(s) {
  return s.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? el('strong', {}, part) : part));
}
