// Scrolling text inside a card (round 6): whole lines only, a soft fade at the bottom edge while there is more to read,
// and keyboard focus when the text overflows (so the full text is reachable without a mouse). DOM only.
const boxes = new Set();
let listening = false;

/** Fits the box to whole lines when its text overflows; sets the fade and the focus stop. */
export function wholeLines(box, label = 'Text') {
  if (!box?.isConnected) return;
  boxes.add(box);
  if (!listening) {
    listening = true;
    globalThis.addEventListener?.('resize', () => boxes.forEach((b) => b.isConnected && wholeLines(b, b.getAttribute('aria-label') || undefined)));
  }
  if (!box.dataset.scrollFade) {
    box.dataset.scrollFade = '1';
    box.addEventListener('scroll', () => updateFade(box), { passive: true });
  }
  box.style.maxHeight = '';
  const cs = getComputedStyle(box);
  const lh = parseFloat(cs.lineHeight) || parseFloat(cs.fontSize) * 1.3;
  const pad = parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom);
  const frame = box.offsetHeight - box.clientHeight; // borders
  if (box.scrollHeight > box.clientHeight + 1) {
    const content = Math.max(lh, Math.floor((box.clientHeight - pad) / lh) * lh);
    box.style.maxHeight = `${content + pad + frame}px`;
    box.tabIndex = 0;
    box.setAttribute('role', 'region');
    if (label) box.setAttribute('aria-label', label);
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
