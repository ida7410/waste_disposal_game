// Scrolling text inside a card: whole lines only, a soft fade at the bottom edge while there is more to read, and keyboard
// focus when the text overflows (so the full text is reachable without a mouse). Measured after layout (round 8): once
// when drawn, again on the next frame, and whenever the card's size changes (ResizeObserver on the card). DOM only.
const boxes = new Map(); // box -> { observer }
let listening = false;

/** Registers a scrolling box (or re-measures it). label: its accessible name when it overflows. */
export function wholeLines(box, label = 'Text') {
  if (!box) return;
  if (!boxes.has(box)) {
    const card = box.parentElement ?? box;
    const observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => schedule(box)) : null;
    observer?.observe(card);
    boxes.set(box, { observer, label });
    box.addEventListener('scroll', () => updateFade(box), { passive: true });
  }
  boxes.get(box).label = label;
  schedule(box);
  if (!listening) {
    listening = true;
    globalThis.addEventListener?.('resize', () => boxes.forEach((_, b) => schedule(b)));
    globalThis.visualViewport?.addEventListener('resize', () => boxes.forEach((_, b) => schedule(b)));
  }
}

const pending = new Set();
function schedule(box) {
  if (pending.has(box)) return;
  pending.add(box);
  requestAnimationFrame(() => {
    pending.delete(box);
    if (box.isConnected) measure(box);
    else { boxes.get(box)?.observer?.disconnect(); boxes.delete(box); }
  });
}

// No max-height when the text fits. When it does not, the box shows whole lines only.
function measure(box) {
  const entry = boxes.get(box);
  box.style.maxHeight = '';
  const cs = getComputedStyle(box);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const frame = box.offsetHeight - box.clientHeight; // borders
  const overflows = box.scrollHeight > box.clientHeight + 1;
  if (overflows) {
    const content = Math.max(lh, Math.floor((box.clientHeight - pad) / lh) * lh);
    box.style.maxHeight = `${content + pad + frame}px`;
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    if (entry?.label) box.setAttribute('aria-label', entry.label);
  } else {
    box.removeAttribute('tabindex');
    if (box.getAttribute('role') === 'region') box.removeAttribute('role');
  }
  updateFade(box);
}

function updateFade(box) {
  const more = box.scrollHeight > box.clientHeight + 1 && box.scrollTop + box.clientHeight < box.scrollHeight - 2;
  box.classList.toggle('is-more', more);
}
