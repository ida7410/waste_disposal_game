// The frame every walkthrough shares (SPEC.md 15.4): Learn the Rules, Which Bin? and Bin Day. The band with Back
// and Skip, page changes, the Meet the Item page, the right button's check, the tip card (Prev, "N of total", Next)
// and the Result page. Each walkthrough builds only its own pages (learn-walkthrough.js, sort-walkthrough.js). DOM only.
import { el } from '../dom.js';
import { band } from '../band.js';

const GREEN_MS = 450; // the right button shows its check this long, then the next page opens

// **bold** becomes <strong>; everything else is plain text.
export function richText(s) {
  return s.split(/\*\*(.+?)\*\*/).map((part, i) => (i % 2 ? el('strong', {}, part) : part));
}

/**
 * Starts a walkthrough. Pages are numbered 0 (Meet the Item) to `last` (the Result); `total` is the count the tip
 * card shows ("N of total"). render(page) builds a page's content, using the helpers this returns. finish runs from
 * the last page's Finish buttons; onSkip (the band's Skip) and onLeave (the band's back arrow) leave the walkthrough.
 * Returns { show, pick, meetPage, resultPage, tipCard, stop }.
 */
export function startWalkthrough(root, { title, screenClass, last, total, render, finish, onSkip, onLeave }) {
  let page = 0;
  let timer = null;

  function show(n) {
    clearTimeout(timer);
    timer = null;
    page = Math.max(0, Math.min(last, n));
    root.replaceChildren(el('div', { class: screenClass }, chrome(), render(page)));
    // Focus the band title as mount() does, without scrolling: each page starts at the top.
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

  // The right button turns green with a check, `others` stop working, then the next page opens.
  function pick(btn, others) {
    if (timer) return;
    btn.classList.replace('wt-glow', 'wt-right');
    btn.append(el('span', { class: 'wt-check', 'aria-hidden': 'true' }, '✓'));
    others.forEach((b) => { b.disabled = true; });
    timer = setTimeout(() => show(page + 1), GREEN_MS);
  }

  // Meet the Item: the item card, the numbered points, the line on what comes next, and Start.
  function meetPage(itemCard, meet, lede) {
    return el('div', { class: 'wt-content' },
      itemCard,
      el('section', { class: 'wt-card' },
        el('h2', {}, 'Meet the Item'),
        el('ol', { class: 'wt-points' },
          meet.map((text, i) => el('li', {},
            el('span', { class: 'wt-dot', 'aria-hidden': 'true' }, String(i + 1)),
            el('span', {}, richText(text))))),
        el('p', { class: 'wt-lede' }, lede)),
      el('button', { class: 'btn btn-primary wt-start', type: 'button', onclick: () => show(1) }, 'Start'));
  }

  // The Result: "It goes in the" and the bin's chip, Finish Tutorial, and the tip with the item's reason.
  function resultPage(itemCard, bin, binId, tip) {
    const chip = el('span', { class: 'wt-bin', style: { '--wt-bin': bin?.color ?? 'var(--color-brand)' } }, bin?.label ?? binId);
    return el('div', { class: 'wt-content' },
      itemCard,
      el('section', { class: 'wt-card' },
        el('p', { class: 'wt-kicker' }, 'Result'),
        el('h2', { class: 'wt-result' }, 'It goes in the ', chip),
        el('button', { class: 'btn btn-primary wt-finish wt-glow', type: 'button', onclick: () => leave(finish) }, 'Finish Tutorial')),
      tipCard(tip, total));
  }

  // The explanation card, with Prev, "N of total" and Next (Finish on the last page).
  function tipCard(text, n) {
    return el('div', { class: 'wt-tip', role: 'status' },
      el('p', {}, richText(text)),
      el('div', { class: 'wt-nav' },
        el('button', { class: 'btn wt-prev', type: 'button', disabled: n === 1, onclick: () => show(page - 1) }, '‹ Prev'),
        el('span', { class: 'wt-count' }, `${n} of ${total}`),
        el('button', { class: 'btn btn-primary wt-next', type: 'button', onclick: () => (page === last ? leave(finish) : show(page + 1)) },
          page === last ? 'Finish' : 'Next ›')));
  }

  return { show, pick, meetPage, resultPage, tipCard, stop() { clearTimeout(timer); timer = null; } };
}
