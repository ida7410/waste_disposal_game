// The Which Bin? and Bin Day walkthroughs (SPEC.md 15.4, rounds 28 and 29): one example item, page by page, like
// Learn the Rules. Pages: Meet the Item, then (Bin Day) one Get It Ready page per prep step, then Pick the Bin (the
// game's bin buttons; only the right one works, it glows), then the Result. Nothing is scored or recorded. The
// frame (band, Skip, the tip card, Meet and Result) is js/tutorials/walkthrough-frame.js. DOM only.
import { el } from '../dom.js';
import { binButton, binRow as binNav } from '../modes/bin-buttons.js';
import { drawPrepItem, drawWithLabelShowing } from '../art/prep-art.js';
import { createItemState, applyAction } from '../state.js';
import { stateChips, toolLabel } from '../text.js';
import { itemCard as learnItemCard } from '../learn-cards.js';
import { startWalkthrough } from './walkthrough-frame.js';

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
  const binPageNo = prep.length + 1; // page numbers: 0 Meet, 1..prep.length Get It Ready, then Pick the Bin, then the Result
  const bin = data.bins.find((b) => b.id === item.bin);

  const wt = startWalkthrough(root, {
    title,
    screenClass: `screen wt-screen learn sort-wt${isPrep ? ' prep-wt' : ''}`,
    last: total,
    total,
    render: (page) => (page === 0 ? wt.meetPage(itemCard(0), steps.meet, steps.lede)
      : page < binPageNo ? readyPage(page - 1)
        : page === binPageNo ? binPage()
          : wt.resultPage(itemCard(prep.length), bin, item.bin, [item.reason, steps.result].join(' '))),
    finish: onFinish,
    onSkip,
    onLeave,
  });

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

  // The glowing button that works, or a faded one that does nothing. A tap stops the page's tools and bins.
  function only(right) {
    const pick = (e) => wt.pick(e.currentTarget, e.currentTarget.closest('.wt-content').querySelectorAll('.tools button, .bins button'));
    return right
      ? { class: 'wt-glow', disabled: false, onclick: pick }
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
    return binNav(data.bins.map((b) => {
      const o = only(b.id === rightBin);
      return binButton(b, { extraClass: o.class, disabled: o.disabled, onclick: o.onclick });
    }));
  }

  // Get It Ready (Bin Day): the item as it is before this step, the tools (only this step's tool works) and the bins
  // faded, so the screen looks like the game.
  function readyPage(k) {
    return el('div', { class: 'wt-content' }, itemCard(k), toolRow(prep[k].tool), binRow(null), wt.tipCard(prep[k].tip, k + 1));
  }

  function binPage() {
    return el('div', { class: 'wt-content' }, itemCard(prep.length), toolRow(null), binRow(item.bin), wt.tipCard(steps.tip, binPageNo));
  }

  wt.show(0);
  return { stop: wt.stop };
}
