// The Which Bin? walkthrough (SPEC.md 15.4, round 28): one example item, page by page, like Learn the Rules.
// Pages: Meet the Item, Pick the Bin (the game's bin buttons; only the right bin works, it glows), the Result.
// Nothing is scored or recorded. DOM only.
import { el } from '../dom.js';
import { band } from '../band.js';
import { binIconSvg } from '../art/bins.js';
import { drawWithLabelShowing } from '../art/prep-art.js';
import { itemCard as learnItemCard } from '../learn-cards.js';
import { richText } from './learn-walkthrough.js';

const GREEN_MS = 450; // the right bin shows its check this long, then the result opens

/**
 * steps: the walkthrough data from tutorial-data.js ({ meet, lede, tip, result }). The right bin is the item's own bin.
 * onFinish runs after the last page; onSkip (the band's Skip) and onLeave (the band's back arrow) leave it.
 * Returns { stop } so the caller can end it (cancels a pending page change).
 */
export function startWhichBinWalkthrough(root, { item, data, title, steps, onFinish, onSkip, onLeave }) {
  const total = 2; // Pick the Bin and the Result
  const last = 2; // page numbers: 0 Meet, 1 Pick the Bin, 2 the Result
  const bin = data.bins.find((b) => b.id === item.bin);
  let page = 0;
  let timer = null;

  function show(n) {
    clearTimeout(timer);
    timer = null;
    page = Math.max(0, Math.min(last, n));
    const content = page === 0 ? meetPage() : page === 1 ? binPage() : resultPage();
    root.replaceChildren(el('div', { class: 'screen wt-screen learn which-wt' }, chrome(), content));
    root.querySelector('[data-autofocus]')?.focus({ preventScroll: true });
    window.scrollTo(0, 0);
  }

  function chrome() {
    const header = band({ title, back: { label: 'Back', onClick: () => leave(onLeave) } });
    header.querySelector('.band-row').append(
      el('button', { class: 'wt-skip', type: 'button', onclick: () => leave(onSkip) }, 'Skip')
    );
    return header;
  }

  function leave(fn) {
    clearTimeout(timer);
    timer = null;
    fn();
  }

  // The same item card as Learn's walkthrough, with the item drawn as in the Which Bin? game. No Read label.
  function itemCard() {
    const { card, art, name } = learnItemCard({ label: 'The item' });
    art.innerHTML = drawWithLabelShowing(item);
    name.textContent = item.name;
    return card;
  }

  function meetPage() {
    return el('div', { class: 'wt-content' },
      itemCard(),
      el('section', { class: 'wt-card' },
        el('h2', {}, 'Meet the Item'),
        el('ol', { class: 'wt-points' },
          steps.meet.map((text, i) => el('li', {},
            el('span', { class: 'wt-dot', 'aria-hidden': 'true' }, String(i + 1)),
            el('span', {}, richText(text))))),
        el('p', { class: 'wt-lede' }, steps.lede)),
      el('button', { class: 'btn btn-primary wt-start', type: 'button', onclick: () => show(1) }, 'Start'));
  }

  // The game's bin buttons. Only the item's bin works (it glows); the others are faded and do nothing.
  function binPage() {
    const bins = data.bins.map((b) => {
      const right = b.id === item.bin;
      return el('button', {
        class: `bin ${right ? 'wt-glow' : 'wt-off'}`, type: 'button', 'data-bin': b.id, disabled: !right,
        style: { '--bin-color': b.color ?? '#5f6b7a' },
        onclick: right ? (e) => pick(e.currentTarget) : null,
      }, el('span', { class: 'bin-icon', html: binIconSvg(b.id) }), el('span', { class: 'bin-label' }, b.label));
    });
    return el('div', { class: 'wt-content' },
      itemCard(),
      el('nav', { class: 'bins', 'aria-label': 'Bins', style: { '--bin-count': String(bins.length) } }, bins),
      tipCard(steps.tip, 1));
  }

  // The right bin gets a check for a moment, then the result opens.
  function pick(btn) {
    if (timer) return;
    btn.classList.replace('wt-glow', 'wt-right');
    btn.append(el('span', { class: 'wt-check', 'aria-hidden': 'true' }, '✓'));
    btn.closest('.bins').querySelectorAll('button').forEach((b) => { b.disabled = true; });
    timer = setTimeout(() => show(page + 1), GREEN_MS);
  }

  function resultPage() {
    const chip = el('span', { class: 'wt-bin', style: { '--wt-bin': bin?.color ?? 'var(--color-brand)' } }, bin?.label ?? item.bin);
    return el('div', { class: 'wt-content' },
      itemCard(),
      el('section', { class: 'wt-card' },
        el('p', { class: 'wt-kicker' }, 'Result'),
        el('h2', { class: 'wt-result' }, 'It goes in the ', chip),
        el('button', { class: 'btn btn-primary wt-finish wt-glow', type: 'button', onclick: () => leave(onFinish) }, 'Finish Tutorial')),
      tipCard([item.reason, steps.result].join(' '), 2));
  }

  // The explanation card under the bins or the result, with Prev, "N of 2" and Next (Finish on the last page).
  function tipCard(text, n) {
    return el('div', { class: 'wt-tip', role: 'status' },
      el('p', {}, richText(text)),
      el('div', { class: 'wt-nav' },
        el('button', { class: 'btn wt-prev', type: 'button', disabled: n === 1, onclick: () => show(page - 1) }, '‹ Prev'),
        el('span', { class: 'wt-count' }, `${n} of ${total}`),
        el('button', { class: 'btn btn-primary wt-next', type: 'button', onclick: () => (page === last ? leave(onFinish) : show(page + 1)) },
          page === last ? 'Finish' : 'Next ›')));
  }

  show(0);
  return { stop() { clearTimeout(timer); timer = null; } };
}
