// The Which Bin? and Bin Day walkthroughs (SPEC.md 15.4, rounds 28 and 29): one example item, page by page, like
// Learn the Rules. Pages: Meet the Item, then (Bin Day) one Get It Ready page per prep step, then Pick the Bin (the
// game's bin buttons; only the right one works, it glows), then the Result. Nothing is scored or recorded. DOM only.
import { el } from '../dom.js';
import { band } from '../band.js';
import { binIconSvg } from '../art/bins.js';
import { drawPrepItem, drawWithLabelShowing } from '../art/prep-art.js';
import { createItemState, applyAction } from '../state.js';
import { stateChips, toolLabel } from '../text.js';
import { itemCard as learnItemCard } from '../learn-cards.js';
import { richText } from './learn-walkthrough.js';

const GREEN_MS = 450; // the right button shows its check this long, then the next page opens

/**
 * steps: the walkthrough data from tutorial-data.js ({ meet, lede, prep?, tip, result }). The right bin is the
 * item's own bin. prep (Bin Day): [{ action, tool, tip }], one Get It Ready page each: `action` is applied to the
 * item, `tool` is the button that works. tools (Bin Day): the game's tool buttons, all shown.
 * onFinish runs after the last page; onSkip (the band's Skip) and onLeave (the band's back arrow) leave it.
 * Returns { stop } so the caller can end it (cancels a pending page change).
 */
export function startSortWalkthrough(root, { item, data, title, steps, tools = null, onFinish, onSkip, onLeave }) {
  const prep = steps.prep ?? [];
  const isPrep = Array.isArray(tools);
  const total = prep.length + 2; // the Get It Ready pages, Pick the Bin and the Result
  const last = total; // page numbers: 0 Meet, 1..prep.length Get It Ready, then Pick the Bin, then the Result
  const binPageNo = prep.length + 1;
  const bin = data.bins.find((b) => b.id === item.bin);
  let page = 0;
  let timer = null;

  function show(n) {
    clearTimeout(timer);
    timer = null;
    page = Math.max(0, Math.min(last, n));
    let content;
    if (page === 0) content = meetPage();
    else if (page < binPageNo) content = readyPage(page - 1);
    else if (page === binPageNo) content = binPage();
    else content = resultPage();
    root.replaceChildren(el('div', { class: `screen wt-screen learn sort-wt${isPrep ? ' prep-wt' : ''}` }, chrome(), content));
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

  // The item after the first `n` prep steps.
  function stateAfter(n) {
    let s = createItemState(item);
    for (const p of prep.slice(0, n)) s = applyAction(s, p.action).state;
    return s;
  }

  // The same item card as Learn's walkthrough. No Read label. Bin Day shows the state chips above the item, as the
  // game does ("Has liquid" goes once it's emptied).
  function itemCard(n) {
    const { card, art, name } = learnItemCard({ label: 'The item' });
    if (isPrep) {
      const s = stateAfter(n);
      art.innerHTML = drawPrepItem(item, s).svg;
      card.prepend(el('p', { class: 'item-state' }, stateChips(s).map((w) => el('span', { class: 'state-chip' }, w))));
    } else {
      art.innerHTML = drawWithLabelShowing(item);
    }
    name.textContent = item.name;
    return card;
  }

  function meetPage() {
    return el('div', { class: 'wt-content' },
      itemCard(0),
      el('section', { class: 'wt-card' },
        el('h2', {}, 'Meet the Item'),
        el('ol', { class: 'wt-points' },
          steps.meet.map((text, i) => el('li', {},
            el('span', { class: 'wt-dot', 'aria-hidden': 'true' }, String(i + 1)),
            el('span', {}, richText(text))))),
        el('p', { class: 'wt-lede' }, steps.lede)),
      el('button', { class: 'btn btn-primary wt-start', type: 'button', onclick: () => show(1) }, 'Start'));
  }

  // The glowing button that works, or a faded one that does nothing.
  function only(right) {
    return right
      ? { class: 'wt-glow', disabled: false, onclick: (e) => pick(e.currentTarget) }
      : { class: 'wt-off', disabled: true, onclick: null };
  }

  // Bin Day's tool buttons, all shown; only `rightTool` works (null: none do).
  function toolRow(rightTool) {
    if (!isPrep) return null;
    return el('div', { class: 'tools', role: 'group', 'aria-label': 'Prep tools' }, tools.map((a) => {
      const o = only(a === rightTool);
      return el('button', { class: `btn tool ${o.class}`, type: 'button', 'data-action': a, disabled: o.disabled, onclick: o.onclick }, toolLabel(a));
    }));
  }

  // The game's bin buttons; only `rightBin` works (null: none do).
  function binRow(rightBin) {
    const bins = data.bins.map((b) => {
      const o = only(b.id === rightBin);
      return el('button', {
        class: `bin ${o.class}`, type: 'button', 'data-bin': b.id, disabled: o.disabled,
        style: { '--bin-color': b.color ?? '#5f6b7a' }, onclick: o.onclick,
      }, el('span', { class: 'bin-icon', html: binIconSvg(b.id) }), el('span', { class: 'bin-label' }, b.label));
    });
    return el('nav', { class: 'bins', 'aria-label': 'Bins', style: { '--bin-count': String(bins.length) } }, bins);
  }

  // Get It Ready (Bin Day): the item as it is before this step, the tools (only this step's tool works) and the bins
  // faded, so the screen looks like the game.
  function readyPage(k) {
    return el('div', { class: 'wt-content' }, itemCard(k), toolRow(prep[k].tool), binRow(null), tipCard(prep[k].tip, k + 1));
  }

  function binPage() {
    return el('div', { class: 'wt-content' }, itemCard(prep.length), toolRow(null), binRow(item.bin), tipCard(steps.tip, binPageNo));
  }

  // The right button gets a check for a moment, then the next page opens.
  function pick(btn) {
    if (timer) return;
    btn.classList.replace('wt-glow', 'wt-right');
    btn.append(el('span', { class: 'wt-check', 'aria-hidden': 'true' }, '✓'));
    btn.closest('.wt-content').querySelectorAll('.tools button, .bins button').forEach((b) => { b.disabled = true; });
    timer = setTimeout(() => show(page + 1), GREEN_MS);
  }

  function resultPage() {
    const chip = el('span', { class: 'wt-bin', style: { '--wt-bin': bin?.color ?? 'var(--color-brand)' } }, bin?.label ?? item.bin);
    return el('div', { class: 'wt-content' },
      itemCard(prep.length),
      el('section', { class: 'wt-card' },
        el('p', { class: 'wt-kicker' }, 'Result'),
        el('h2', { class: 'wt-result' }, 'It goes in the ', chip),
        el('button', { class: 'btn btn-primary wt-finish wt-glow', type: 'button', onclick: () => leave(onFinish) }, 'Finish Tutorial')),
      tipCard([item.reason, steps.result].join(' '), total));
  }

  // The explanation card, with Prev, "N of total" and Next (Finish on the last page).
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
