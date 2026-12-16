// "Good to Know" (SPEC 16.4): a toggle that opens a short note, closed by default. The result card shows the exit
// leaf's note in it, and Learn's question card shows a question's `goodToKnow`. DOM only.
import { el } from './dom.js';

export function tipBlock(text) {
  const panel = el('p', { class: 'tip-text', hidden: true }, text);
  const btn = el('button', { class: 'tip-toggle', type: 'button', 'aria-expanded': 'false' }, 'Good to Know');
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
  });
  return el('div', { class: 'tip' }, btn, panel);
}
