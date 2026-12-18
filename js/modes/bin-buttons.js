// The bin buttons, their row and the bin chip (SPEC.md 16.4): Which Bin?, Bin Day, the Which Bin? and Bin Day
// walkthroughs and the Item of the Day card build them here, so they look and behave the same. DOM only.
import { el } from '../dom.js';
import { binIconSvg, BIN_FALLBACK_COLOR } from '../art/bins.js';

/** One bin's button: its icon and label on its colour. extraClass is added to `bin` (the walkthrough's glow). */
export function binButton(b, { extraClass = '', disabled = false, onclick = null } = {}) {
  return el('button', {
    class: extraClass ? `bin ${extraClass}` : 'bin', type: 'button', 'data-bin': b.id, disabled,
    style: { '--bin-color': b.color ?? BIN_FALLBACK_COLOR }, onclick,
  }, el('span', { class: 'bin-icon', html: binIconSvg(b.id) }), el('span', { class: 'bin-label' }, b.label));
}

/** The bin chip on a result card (and the Item of the Day card): the bin's icon and name on its colour. */
export function binChip({ id, label, color }) {
  return el('span', { class: 'binchip', style: { '--bin-color': color ?? BIN_FALLBACK_COLOR } },
    el('span', { class: 'binchip-icon', html: binIconSvg(id) }), el('span', {}, label));
}

/** The row of bin buttons. */
export function binRow(buttons) {
  return el('nav', { class: 'bins', 'aria-label': 'Bins', style: { '--bin-count': String(buttons.length) } }, buttons);
}

/** A new item: every bin works again and loses the last answer's marks. */
export function resetBins(binEls) {
  for (const b of binEls) {
    b.classList.remove('is-correct', 'is-chosen', 'is-dim');
    b.querySelector('.splash')?.remove();
    b.disabled = false;
    b.setAttribute('aria-label', b.textContent);
  }
}

/** After an answer: every bin stops; the right bin and the chosen one are marked, the others dimmed. */
export function markBins(binEls, correctBin, chosenBin) {
  for (const b of binEls) {
    const id = b.dataset.bin;
    b.disabled = true;
    b.classList.toggle('is-correct', id === correctBin);
    b.classList.toggle('is-chosen', id === chosenBin);
    b.classList.toggle('is-dim', id !== correctBin && id !== chosenBin);
    if (id === correctBin) b.setAttribute('aria-label', `${b.textContent} (right bin)`);
  }
}
