// Home layout checks (dev only, not part of the game): both lead-card states at 300, 360, 375, 390 and 1280 px.
//
// Needs the game running (node scripts/dev-api.mjs --memory) and Playwright (npm install, a dev dependency).
// Uses the Chrome installed on this machine (channel "chrome"); if that is missing, run `npx playwright install chromium`.
//
//   node scripts/check-home-layout.mjs              # checks only
//   node scripts/check-home-layout.mjs --shots out/  # also saves Home screenshots in out/
//   node scripts/check-home-layout.mjs --no-webkit   # skips the WebKit (iPhone) checks
//
// Exits 1 when a check fails. It checks: no sideways scroll; no two text boxes overlap; nothing (play button, chip,
// Replay) outside its card; the lead card's description to action row gap is 12 px; the action row is 56 px; equal
// padding on all four sides; Play spans the card's content box; both lead-card states the same height; the visible
// gap from the title's baseline to the description's cap height is 8 px on step rows and level rows and 6 px on the
// Sorting Book row (round 13); each step's level list fits the screen without scrolling (not at 300x420); the Start Here chip never overlaps the play button; step rows hold the play button inside them.
import { chromium, webkit, devices } from 'playwright';
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { TUTORIALS } from '../js/tutorials/tutorial-data.js';

// Learn Chapter 2's longest question (its examples note is the longest), used for the fit checks.
const PAPER_Q = '.question-text:has-text("paper or cardboard")';

const APP = process.env.APP_URL ?? 'http://localhost:8787/';
const shotsArg = process.argv.indexOf('--shots');
const shotsDir = shotsArg > -1 ? process.argv[shotsArg + 1] : null;
if (shotsDir) mkdirSync(shotsDir, { recursive: true });
const noWebkit = process.argv.includes('--no-webkit');

const SIZES = [[300, 420], [360, 640], [375, 667], [390, 844], [1280, 800]];

// Runs in the page. The visible gap uses the font metrics (canvas), so it is the distance the eye sees.
const PAGE_CHECK = () => {
  const metrics = (el, isTitle) => {
    const cs = getComputedStyle(el); const c = document.createElement('canvas').getContext('2d');
    c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const m = c.measureText('H'); const fa = m.fontBoundingBoxAscent, fd = m.fontBoundingBoxDescent, cap = m.actualBoundingBoxAscent;
    const lh = parseFloat(cs.lineHeight); const r = el.getBoundingClientRect();
    const lines = isTitle ? Math.max(1, Math.round(r.height / lh)) : 1;
    const baseline = r.top + (lh - (fa + fd)) / 2 + fa + (lines - 1) * lh;
    return { baseline, capTop: baseline - cap };
  };
  const visibleGap = (t, d) => (t && d ? Math.round((metrics(d, false).capTop - metrics(t, true).baseline) * 10) / 10 : null);
  const R = (e) => (e ? e.getBoundingClientRect() : null);
  const overlap = (a, b) => a && b && a.left < b.right - 0.5 && b.left < a.right - 0.5 && a.top < b.bottom - 0.5 && b.top < a.bottom - 0.5;
  const inside = (inner, outer) => inner && outer && inner.left >= outer.left - 0.5 && inner.right <= outer.right + 0.5 && inner.top >= outer.top - 0.5 && inner.bottom <= outer.bottom + 0.5;

  const card = document.querySelector('.lead-card'); const cr = card.getBoundingClientRect(); const cs = getComputedStyle(card);
  const bt = parseFloat(cs.borderTopWidth), br = parseFloat(cs.borderRightWidth), bb = parseFloat(cs.borderBottomWidth), bl = parseFloat(cs.borderLeftWidth);
  // The text the eye reads: the title, or on the done card (one row) the one-line result.
  const plain = card.classList.contains('is-plain') && window.innerHeight <= 460; // the one-row done card
  const textEl = card.querySelector(plain ? '.lead-compact' : '.lead-text');
  const text = R(textEl); const sub = R(card.querySelector('.lead-sub')); const act = R(card.querySelector('.actions'));
  const play = card.querySelector('.btn.gold'); const replay = card.querySelector('.btn-replay');
  const contentW = cr.width - bl - br - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight);

  // Text boxes and controls on Home: no two may overlap.
  const boxes = [];
  // The content box (without padding): the padding is invisible room for descenders, not text.
  const content = (el) => { if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { left: r.left + parseFloat(cs.paddingLeft), right: r.right - parseFloat(cs.paddingRight), top: r.top + parseFloat(cs.paddingTop), bottom: r.bottom - parseFloat(cs.paddingBottom) }; };
  const add = (label, el) => { const r = content(el); if (r && r.right > r.left && r.bottom > r.top) boxes.push({ label, r }); };
  add('title', card.querySelector('.lead-text')); add('description', card.querySelector('.lead-sub'));
  for (const row of document.querySelectorAll('.step-row')) {
    const name = row.querySelector('.step-title')?.textContent;
    add(`${name} title`, row.querySelector('.step-title')); add(`${name} count`, row.querySelector('.step-count-label'));
    add(`${name} chip`, row.querySelector('.start-chip')); add(`${name} description`, row.querySelector('.step-line'));
    add(`${name} play`, row.querySelector('.play-sm'));
  }
  const bk = document.querySelector('.book-row');
  if (bk) { add('book title', bk.querySelector('.book-title')); add('book description', bk.querySelector('.book-text .meta')); }
  const overlaps = [];
  // A title and its own description are checked by their visible gap (below): their line boxes overlap by the leading
  // that the 1.25 description gives back with its negative margin, but no glyphs touch.
  const sameItem = (x, y) => x.label.replace(/ (title|count|chip|description)$/, '') === y.label.replace(/ (title|count|chip|description)$/, '');
  for (let i = 0; i < boxes.length; i++) for (let j = i + 1; j < boxes.length; j++) if (!sameItem(boxes[i], boxes[j]) && overlap(boxes[i].r, boxes[j].r)) overlaps.push(`${boxes[i].label} / ${boxes[j].label}`);

  // Nothing outside its card: the lead card's controls, and each row's play button and chip inside the row.
  const outside = [];
  for (const sel of ['.lead-text', '.lead-sub', '.actions', '.btn.gold', '.btn-replay', '.marks-row']) {
    const e = card.querySelector(sel); if (e && getComputedStyle(e).display !== 'none' && !inside(R(e), cr)) outside.push(`lead ${sel}`);
  }
  const rows = [...document.querySelectorAll('.step-row')].map((row) => {
    const rr = row.getBoundingClientRect(); const t = row.querySelector('.step-title'), l = row.querySelector('.step-line');
    const chip = row.querySelector('.start-chip'); const chipShown = chip && getComputedStyle(chip).display !== 'none';
    const playR = R(row.querySelector('.play-sm'));
    if (playR && !inside(playR, rr)) outside.push(`${t.textContent} play`);
    // The play button's bottom edge (its 4 px shadow) included.
    if (playR && playR.bottom + 4 > rr.bottom + 0.5) outside.push(`${t.textContent} play edge`);
    if (chipShown && playR && R(chip).right > playR.left - 4) overlaps.push(`${t.textContent} chip / play`);
    const rcs = getComputedStyle(row); const bl = parseFloat(rcs.borderLeftWidth), brw = parseFloat(rcs.borderRightWidth);
    const badgeR = R(row.querySelector('.step-badge')); const titleR = R(row.querySelector('.step-title'));
    const insets = badgeR && playR ? { left: Math.round((badgeR.left - rr.left - bl) * 10) / 10, right: Math.round((rr.right - brw - playR.right) * 10) / 10, gap: Math.round((titleR.left - badgeR.right) * 10) / 10, padTop: parseFloat(rcs.paddingTop), padBottom: parseFloat(rcs.paddingBottom) } : null;
    return { text: t.textContent, gap: visibleGap(t, l), rowH: Math.round(rr.height * 10) / 10, insets };
  });
  const book = bk ? { gap: visibleGap(bk.querySelector('.book-title'), bk.querySelector('.book-text .meta')), insets: (() => { const br = bk.getBoundingClientRect(); const icon = R(bk.querySelector('svg')); const bar = R(bk.querySelector('.bookbar')); const bcs = getComputedStyle(bk); const iconCol = R(bk.querySelector('svg').parentElement); const tt = R(bk.querySelector('.book-title')); return icon && bar ? { left: Math.round((icon.left - br.left - parseFloat(bcs.borderLeftWidth)) * 10) / 10, right: Math.round((br.right - parseFloat(bcs.borderRightWidth) - bar.right) * 10) / 10, gap: Math.round((tt.left - iconCol.right) * 10) / 10, padTop: parseFloat(bcs.paddingTop), padBottom: parseFloat(bcs.paddingBottom) } : null; })() } : null;
  // Floors: body text at least 14 px, tap targets at least 44 px (labels such as chips and pill numbers are not body text).
  const floorText = [];
  for (const sel of ['.step-line', '.book-text .meta', '.step-count-label']) for (const e of document.querySelectorAll(sel)) {
    if (getComputedStyle(e).display !== 'none' && parseFloat(getComputedStyle(e).fontSize) < 14) floorText.push(`${sel} ${getComputedStyle(e).fontSize}`);
  }
  const floorTargets = [];
  for (const sel of ['.step-main', '.play-sm', '.btn.gold', '.btn-replay', '.links .link', '.book-row']) for (const e of document.querySelectorAll(sel)) {
    const r = e.getBoundingClientRect(); if (r.width > 0 && (r.width < 44 || r.height < 44)) floorTargets.push(`${sel} ${Math.round(r.width)}x${Math.round(r.height)}`);
  }
  const short = window.innerHeight <= 460;
  const oneRow = getComputedStyle(card).flexDirection === 'row';
  const levelRows = [];
  // The level rows are not on Home; they are checked by the caller.
  return {
    scrollW: document.documentElement.scrollWidth, viewportW: document.documentElement.clientWidth,
    scrollH: document.documentElement.scrollHeight, viewportH: window.innerHeight,
    cardH: Math.round(cr.height * 10) / 10, cardTop: Math.round(cr.top * 10) / 10,
    // On short screens the text is hidden in the one-row card: the padding is measured from the action row.
    padT: Math.round(((window.innerHeight <= 460 ? act.top : text.top) - cr.top - bt) * 10) / 10, padB: Math.round((cr.bottom - bb - act.bottom) * 10) / 10,
    padL: Math.round((text.left - cr.left - bl) * 10) / 10, padR: Math.round((cr.right - br - act.right) * 10) / 10,
    // The one-line result (short screens): cut off with an ellipsis? (It must fit at 300, 360 and 375 wide.)
    compactOverflow: plain && getComputedStyle(textEl).display !== 'none' ? textEl.scrollWidth > textEl.clientWidth + 1 : false,
    compactShort: plain && textEl.classList.contains('is-short'),
    descToActions: Math.round((act.top - sub.bottom) * 10) / 10, actionH: Math.round(act.height * 10) / 10,
    playWidth: play && !card.classList.contains('is-plain') ? Math.round(play.getBoundingClientRect().width * 10) / 10 : null,
    contentW: Math.round(contentW * 10) / 10,
    titleGap: visibleGap(card.querySelector('.lead-text'), card.querySelector('.lead-sub')),
    titleBoxGap: Math.round((sub.top - text.bottom) * 10) / 10,
    replayInside: replay ? inside(R(replay), cr) : null,
    overlaps, outside, rows, book, levelRows, floorText, floorTargets, short, oneRow,
  };
};

// The level rows: title to description, measured the same way.
const LEVEL_CHECK = () => {
  const metrics = (el, isTitle) => {
    const cs = getComputedStyle(el); const c = document.createElement('canvas').getContext('2d');
    c.font = cs.fontWeight + ' ' + cs.fontSize + ' ' + cs.fontFamily;
    const m = c.measureText('H'); const fa = m.fontBoundingBoxAscent, fd = m.fontBoundingBoxDescent, cap = m.actualBoundingBoxAscent;
    const lh = parseFloat(cs.lineHeight); const r = el.getBoundingClientRect();
    const lines = isTitle ? Math.max(1, Math.round(r.height / lh)) : 1;
    return { baseline: r.top + (lh - (fa + fd)) / 2 + fa + (lines - 1) * lh, capTop: r.top + (lh - (fa + fd)) / 2 + fa + (lines - 1) * lh - cap };
  };
  return [...document.querySelectorAll('.level-row')].map((r) => {
    const n = r.querySelector('.level-name'), m = r.querySelector('.level-meta');
    return { text: n.textContent, gap: Math.round((metrics(m, false).capTop - metrics(n, true).baseline) * 10) / 10 };
  });
};

async function openHome(page) {
  await page.goto(APP);
  // The privacy note and the nickname prompt (first visit, online features on).
  const ok = page.getByRole('button', { name: 'OK', exact: true });
  if (await ok.isVisible({ timeout: 3000 }).catch(() => false)) {
    await ok.click();
    await page.getByRole('button', { name: 'Skip', exact: true }).click();
  }
  await page.waitForSelector('.step-main');
}


// Which Bin? on short screens (460 px tall or less), ui-fluid round 4: no page scroll, the bin tray on screen, the item
// in the same place before and after an answer, the result card with its heading, bin and Next in view, and the band
// title on one line.
async function checkWhichBin(browser, W, H, failures) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  const tag = `${W}x${H} Which Bin?`;
  try {
    await openHome(page);
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    await page.reload(); await page.waitForSelector('.step-main');
    await page.locator('.step-row').nth(1).locator('.step-main').click();
    await page.locator('.level-row').first().click();
    await page.waitForSelector('.bin');
    await page.waitForTimeout(300);
    const before = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect();
      const bins = r('.bins'); const item = r('.item'); const title = document.querySelector('.band-title');
      return {
        scrollH: document.documentElement.scrollHeight - innerHeight, binsBottom: bins ? bins.bottom : null, itemTop: item ? item.top : null,
        titleLines: Math.round(title.getBoundingClientRect().height / parseFloat(getComputedStyle(title).lineHeight)),
        titleOverflow: title.scrollWidth - title.clientWidth,
      };
    });
    if (before.scrollH > 1) failures.push(`${tag} before: the page scrolls ${before.scrollH}px (must fit)`);
    if (before.binsBottom === null || before.binsBottom > H + 0.5) failures.push(`${tag} before: the bin tray is cut off (bottom ${before.binsBottom})`);
    if (before.titleLines > 1) failures.push(`${tag}: the band title wraps to ${before.titleLines} lines`);
    await page.locator('.bin:not([disabled])').first().click();
    await page.waitForTimeout(300);
    const after = await page.evaluate(() => {
      const r = (s) => document.querySelector(s)?.getBoundingClientRect();
      const next = [...document.querySelectorAll('.sheet .btn-primary')].find((b) => b.offsetParent)?.getBoundingClientRect();
      const head = r('.feedback-hd'); const card = r('.sheet .feedback'); const item = r('.item');
      return {
        scrollH: document.documentElement.scrollHeight - innerHeight, itemTop: item ? item.top : null,
        nextBottom: next ? next.bottom : null, nextInCard: next && card ? next.bottom <= card.bottom + 0.5 : false,
        headTop: head ? head.top : null, cardTop: card ? card.top : null,
      };
    });
    if (after.scrollH > 1) failures.push(`${tag} after: the page scrolls ${after.scrollH}px (must fit)`);
    if (after.nextBottom === null || !after.nextInCard || after.nextBottom > H + 0.5) failures.push(`${tag} after: Next is not fully in view`);
    if (after.headTop === null || after.headTop < after.cardTop - 0.5) failures.push(`${tag} after: the result heading is cut off at the top of the card`);
    if (before.itemTop !== null && after.itemTop !== null && Math.abs(before.itemTop - after.itemTop) > 0.5) failures.push(`${tag}: the item moved when the result appeared (${before.itemTop} to ${after.itemTop})`);
    console.log(`${tag}: scroll before ${before.scrollH}px, after ${after.scrollH}px, bins end at ${Math.round(before.binsBottom)} of ${H}, item top ${Math.round(before.itemTop)} / ${Math.round(after.itemTop)}, Next ends at ${Math.round(after.nextBottom)}, title ${before.titleLines} line(s), title ellipsis ${before.titleOverflow}px`);
  } finally {
    await context.close();
  }
}


// ui-fluid, round 5: on short screens (300 x 420) the four game screens fit without a page scroll, and no band title on
// any level has an ellipsis (a long title moves its level to the line under the progress bar).
async function checkShortScreens(browser, failures) {
  const context = await browser.newContext({ viewport: { width: 300, height: 420 }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  const noScroll = async (tag) => {
    const over = await page.evaluate(() => document.documentElement.scrollHeight - innerHeight);
    if (over > 1) failures.push(`300x420 ${tag}: the page scrolls ${over}px (must fit)`);
    return over;
  };
  const titleFits = async (tag) => {
    const over = await page.evaluate(() => { const t = document.querySelector('.band-title'); return t ? t.scrollWidth - t.clientWidth : 0; });
    if (over > 1) failures.push(`300x420 ${tag}: the band title is cut off (${over}px)`);
    // At least 8 px between the title's text and the Score pill (round 6).
    const gap = await page.evaluate(() => {
      const t = document.querySelector('.band-title'); const p = document.querySelector('.band .pill');
      if (!t || !p) return null;
      const r = document.createRange(); r.selectNodeContents(t);
      return p.getBoundingClientRect().left - r.getBoundingClientRect().right;
    });
    if (gap !== null && gap < 7.5) failures.push(`300x420 ${tag}: the title is ${gap.toFixed(1)}px from the Score pill (8)`);
  };
  const home = async () => { await page.goto(APP); await page.waitForSelector('.step-main'); };
  try {
    await openHome(page);
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    await page.evaluate(() => localStorage.removeItem('sortright.daily.v1'));
    // Today's Sort (the lead card's Play).
    await home();
    await page.locator('.lead-card .btn.gold').click();
    await page.waitForSelector('.bin'); await page.waitForTimeout(300);
    await noScroll("Today's Sort");
    // Which Bin? and Bin Day and Learn the Rules: every level's title, and the page fit on the first level.
    for (const [step, name] of [[0, 'Learn the Rules'], [1, 'Which Bin?'], [2, 'Bin Day']]) {
      await home();
      await page.locator('.step-row').nth(step).locator('.step-main').click();
      await page.waitForSelector('.level-row');
      const count = await page.locator('.level-row').count();
      for (let i = 0; i < count; i++) {
        await home();
        await page.locator('.step-row').nth(step).locator('.step-main').click();
        await page.waitForSelector('.level-row');
        await page.locator('.level-row').nth(i).click();
        await page.waitForSelector('.band-title, .bin, .answer');
        await page.waitForTimeout(250);
        await titleFits(`${name} level ${i + 1}`);
        if (i === 0) await noScroll(name);
      }
    }
    // Learn the Rules: the gutter (the item and the card line up with the band), and Chapter 2's "Is it paper or cardboard?"
    // (its longest question, reached by answering No) with both answers on screen and no page scroll.
    await home();
    await page.locator('.step-row').nth(0).locator('.step-main').click();
    await page.locator('.level-row').nth(0).click(); await page.waitForSelector('.answer');
    const edges = await page.evaluate(() => [document.querySelector('.band-row').getBoundingClientRect().left, document.querySelector('.ask-item').getBoundingClientRect().left, document.querySelector('.question').getBoundingClientRect().left]);
    if (edges.some((x) => Math.abs(x - edges[0]) > 0.5)) failures.push(`300x420 Learn the Rules: the item and card are not on the gutter (band ${edges[0]}, item ${edges[1]}, card ${edges[2]})`);
    await home();
    await page.locator('.step-row').nth(0).locator('.step-main').click();
    await page.locator('.level-row').nth(1).click(); await page.waitForSelector('.answer');
    for (let i = 0; i < 40; i++) {
      if (await page.locator(PAPER_Q).count()) break;
      const r = await page.evaluate(() => {
        const nx = [...document.querySelectorAll('.feedback button')].find((b) => /Next|See results/.test(b.textContent));
        if (nx) { nx.click(); return 'next'; }
        const no = [...document.querySelectorAll('.answer:not([disabled])')].find((b) => b.dataset.answer === 'no');
        if (no) { no.click(); return 'no'; }
        return 'none';
      });
      if (r === 'none') break;
      await page.waitForTimeout(250);
    }
    if (await page.locator(PAPER_Q).count()) {
      await page.waitForTimeout(300);
      const opts = await page.evaluate(() => ({ bottoms: [...document.querySelectorAll('.answers .answer')].map((b) => b.getBoundingClientRect().bottom), count: document.querySelectorAll('.answers .answer').length }));
      if (opts.count !== 2) failures.push(`300x420 Is it paper or cardboard?: ${opts.count} options (2)`);
      if (opts.bottoms.some((b) => b > 420.5)) failures.push(`300x420 Is it paper or cardboard?: an option is below the screen (bottoms ${opts.bottoms.map(Math.round).join(', ')})`);
      await noScroll('Is it paper or cardboard?');
    } else failures.push('300x420: Is it paper or cardboard? was not reached on Chapter 2');
    console.log("300x420 short screens: Today's Sort, Learn the Rules, Which Bin?, Bin Day fit; every level title fits");
  } finally {
    await context.close();
  }
}

// Round 6: on a result card, Next is fully in view at every size; a long reason scrolls inside the card.
async function checkResultNext(browser, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  try {
    await openHome(page);
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    await page.reload(); await page.waitForSelector('.step-main');
    await page.locator('.step-row').nth(1).locator('.step-main').click();
    await page.locator('.level-row').nth(2).click();
    await page.waitForSelector('.bin');
    await page.locator('.bin:not([disabled])').first().click();
    await page.waitForTimeout(300);
    const box = await page.evaluate(() => {
      const nx = [...document.querySelectorAll('.feedback button')].find((b) => /Next|See results/.test(b.textContent)).getBoundingClientRect();
      const card = document.querySelector('.sheet .feedback').getBoundingClientRect();
      return { nextTop: nx.top, nextBottom: nx.bottom, cardBottom: card.bottom, vh: innerHeight };
    });
    if (box.nextBottom > box.vh + 0.5 || box.nextBottom > box.cardBottom + 0.5) failures.push(`390x844 result: Next is cut off (bottom ${Math.round(box.nextBottom)} of ${box.vh})`);
    console.log(`390x844 result card: Next ends at ${Math.round(box.nextBottom)} of ${box.vh}, card ends at ${Math.round(box.cardBottom)}`);
  } finally {
    await context.close();
  }
}


// Round 7 helpers: the game screens fit the visible height (iPhone toolbars: a viewport shorter than the layout viewport),
// the question card on the taller screens, and the taller Which Bin? sheet.
async function gameFits(page, tag, failures) {
  const r = await page.evaluate(() => {
    const H = innerHeight;
    let bottom = 0;
    for (const e of document.querySelectorAll('.app button, .app .bin, .app .answer, .app .sheet, .app .question, .app .stage')) {
      if (!e.offsetParent && getComputedStyle(e).position !== 'fixed') continue;
      const r = e.getBoundingClientRect(); if (r.height && r.width) bottom = Math.max(bottom, r.bottom);
    }
    return { bottom, H, over: document.documentElement.scrollHeight - innerHeight };
  });
  if (r.over > 1) failures.push(`${tag}: the page scrolls ${r.over}px`);
  if (r.bottom > r.H + 0.5) failures.push(`${tag}: a control is below the visible screen (${Math.round(r.bottom)} of ${r.H})`);
  return r;
}

async function gotoLevel(page, step, index) {
  await page.goto(APP); await page.waitForSelector('.step-main');
  await page.locator('.step-row').nth(step).locator('.step-main').click();
  await page.waitForSelector('.level-row');
  await page.locator('.level-row').nth(index).click();
  await page.waitForSelector('.bin, .answer');
  await page.waitForTimeout(300);
}

// The game screens at a visible height shorter than the layout viewport (390 x 750 is an iPhone with its toolbars shown).
async function checkVisibleHeight(browser, failures) {
  const context = await browser.newContext({ viewport: { width: 390, height: 750 }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  const tag = '390x750 (visible)';
  try {
    await openHome(page);
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    await page.evaluate(() => localStorage.removeItem('sortright.daily.v1'));
    await page.reload(); await page.waitForSelector('.step-main');
    await gotoLevel(page, 1, 0); await gameFits(page, `${tag} Which Bin?`, failures);
    await page.locator('.bin:not([disabled])').first().click(); await page.waitForTimeout(300);
    await gameFits(page, `${tag} Which Bin? after an answer`, failures);
    await page.goto(APP); await page.waitForSelector('.lead-card .btn.gold');
    await page.locator('.lead-card .btn.gold').click(); await page.waitForSelector('.bin'); await page.waitForTimeout(300);
    await gameFits(page, `${tag} Today's Sort`, failures);
    await gotoLevel(page, 2, 0); await gameFits(page, `${tag} Bin Day`, failures);
    await gotoLevel(page, 0, 0); await gameFits(page, `${tag} Learn the Rules`, failures);
    await gotoLevel(page, 0, 1);
    for (let i = 0; i < 40; i++) {
      if (await page.locator(PAPER_Q).count()) break;
      const r = await page.evaluate(() => {
        const nx = [...document.querySelectorAll('.feedback button')].find((b) => /Next|See results/.test(b.textContent));
        if (nx) { nx.click(); return 'next'; }
        const no = [...document.querySelectorAll('.answer:not([disabled])')].find((b) => b.dataset.answer === 'no');
        if (no) { no.click(); return 'no'; }
        return 'none';
      });
      if (r === 'none') break;
      await page.waitForTimeout(250);
    }
    if (await page.locator(PAPER_Q).count()) await gameFits(page, `${tag} Is it paper or cardboard?`, failures);
  } finally {
    await context.close();
  }
}

// Learn the Rules on the taller screens: the question card with its answers on screen, and the item tile at least 64 px.
async function checkLearnTall(browser, W, H, failures) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  const tag = `${W}x${H} Learn the Rules`;
  try {
    await openHome(page);
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    await page.reload(); await page.waitForSelector('.step-main');
    await gotoLevel(page, 0, 1);
    for (let i = 0; i < 40; i++) {
      if (await page.locator(PAPER_Q).count()) break;
      const r = await page.evaluate(() => {
        const nx = [...document.querySelectorAll('.feedback button')].find((b) => /Next|See results/.test(b.textContent));
        if (nx) { nx.click(); return 'next'; }
        const no = [...document.querySelectorAll('.answer:not([disabled])')].find((b) => b.dataset.answer === 'no');
        if (no) { no.click(); return 'no'; }
        return 'none';
      });
      if (r === 'none') break;
      await page.waitForTimeout(250);
    }
    await page.waitForTimeout(300);
    const reached = await page.locator(PAPER_Q).count();
    if (!reached) failures.push(`${tag}: Is it paper or cardboard? was not reached`);
    await gameFits(page, `${tag}${reached ? ' Is it paper or cardboard?' : ''}`, failures);
    const tile = await page.evaluate(() => document.querySelector('.ask-art').getBoundingClientRect().height);
    if (tile < 63) failures.push(`${tag}: the item tile is ${Math.round(tile)}px (at least 64)`);
  } finally {
    await context.close();
  }
}

// Which Bin? on a taller phone: the item does not move when the result appears, and Next is in view.
async function checkTallWhichBin(browser, W, H, failures) {
  const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  const tag = `${W}x${H} Which Bin?`;
  try {
    await openHome(page);
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    await page.reload(); await page.waitForSelector('.step-main');
    await gotoLevel(page, 1, 2);
    const before = await page.evaluate(() => document.querySelector('.item').getBoundingClientRect().top);
    await page.locator('.bin:not([disabled])').first().click(); await page.waitForTimeout(400);
    const after = await page.evaluate(() => {
      const item = document.querySelector('.item').getBoundingClientRect().top;
      const body = document.querySelector('.feedback-body');
      const nx = [...document.querySelectorAll('.feedback button')].find((b) => /Next|See results/.test(b.textContent)).getBoundingClientRect();
      const card = document.querySelector('.sheet .feedback').getBoundingClientRect();
      return { item, nextBottom: nx.bottom, cardBottom: card.bottom, body: body.clientHeight, bodyFull: body.scrollHeight, H: innerHeight };
    });
    if (Math.abs(before - after.item) > 0.5) failures.push(`${tag}: the item moved when the result appeared (${before} to ${after.item})`);
    if (after.nextBottom > after.H + 0.5 || after.nextBottom > after.cardBottom + 0.5) failures.push(`${tag}: Next is not in view`);
    if (after.body < Math.min(66, after.bodyFull) - 1) failures.push(`${tag}: the reason shows ${after.body}px (three lines: 66)`);
    console.log(`${tag}: the item stays at ${Math.round(before)}; the reason box shows ${Math.round(after.body)}px; Next ends at ${Math.round(after.nextBottom)} of ${after.H}`);
  } finally {
    await context.close();
  }
}


// ---- WebKit (round 8): the iPhone profiles, on Safari's engine ----
// The tutorials' Skip buttons are tapped, the coach's bubble is on screen, Learn the Rules' "Is it paper or cardboard?" answers
// are reachable, a long reason scrolls by touch, and nothing is locked. (Playing the three tutorials to their end is not
// automated here: it is checked by hand on the owner's iPhone.)
const WK_DEVICES = ['iPhone SE', 'iPhone 13'];

async function wkPage(browser, name, failures) {
  const context = await browser.newContext({ ...devices[name] });
  const page = await context.newPage();
  page.on('pageerror', (e) => failures.push(`${name} WebKit page error: ${e.message}`));
  await page.goto(APP);
  await page.evaluate(() => { localStorage.clear(); });
  await page.reload(); await page.waitForSelector('.step-main', { timeout: 15000 });
  const ok = page.getByRole('button', { name: 'OK', exact: true });
  if (await ok.isVisible({ timeout: 2000 }).catch(() => false)) { await ok.click(); await page.getByRole('button', { name: 'Skip', exact: true }).click().catch(() => {}); }
  return { context, page };
}

// The coach's Skip: on screen, the element at its centre is the button, and a tap ends the tutorial.
async function wkCoachSkip(page, name, step, failures) {
  await page.locator('.step-row').nth(step).locator('.step-main').tap();
  await page.getByRole('button', { name: 'Try the example' }).tap();
  await page.waitForTimeout(900);
  const r = await page.evaluate(() => {
    const bub = document.querySelector('.coach-bubble'); if (!bub) return null;
    const b = [...bub.querySelectorAll('button')].find((x) => /Skip/.test(x.textContent));
    const rc = b.getBoundingClientRect(); const hit = document.elementFromPoint(rc.left + rc.width / 2, rc.top + rc.height / 2);
    return { onScreen: rc.top >= 0 && rc.bottom <= (visualViewport?.height ?? innerHeight) + 0.5, hit: !!hit && b.contains(hit) };
  });
  const tag = `${name} tutorial step ${step + 1}`;
  if (!r) { failures.push(`${tag}: no coach bubble`); return; }
  if (!r.onScreen) failures.push(`${tag}: the bubble's Skip is below the screen`);
  if (!r.hit) failures.push(`${tag}: something covers the bubble's Skip`);
  await page.getByRole('button', { name: 'Skip tutorial' }).tap().catch(() => failures.push(`${tag}: Skip tutorial could not be tapped`));
  await page.waitForTimeout(300);
  if (await page.locator('.coach-bubble').count()) failures.push(`${tag}: Skip did not end the tutorial`);
}

async function wkRun(browser, failures) {
  for (const name of WK_DEVICES) {
    const { context, page } = await wkPage(browser, name, failures);
    try {
      // The intro's Skip (the tutorial screen): reachable by scrolling, and a tap leaves it.
      await page.locator('.step-row').nth(1).locator('.step-main').tap();
      await page.waitForSelector('.tutorial-screen');
      const skip = page.getByRole('button', { name: 'Skip Tutorial' });
      await skip.scrollIntoViewIfNeeded();
      await skip.tap().catch(() => failures.push(`${name}: Skip Tutorial (intro) could not be tapped`));
      await page.waitForTimeout(300);
      if (await page.locator('.tutorial-screen').count()) failures.push(`${name}: Skip Tutorial (intro) did not leave the intro`);
      // The coach's Skip on each of the three tutorials.
      for (const step of [1, 2]) { // the coach tutorials: Learn the Rules is a walkthrough
        await page.goto(APP); await page.waitForSelector('.step-main');
        // Each tutorial shows once per step: clear the seen flags so the intro comes back.
        await page.evaluate(() => localStorage.removeItem('sortright.tutorials.v1'));
        await page.reload(); await page.waitForSelector('.step-main');
        await wkCoachSkip(page, name, step, failures);
      }
      // Learn the Rules: "Is it paper or cardboard?" (Chapter 2, reached by answering No): every option reachable by scrolling and tappable.
      await page.goto(APP); await page.waitForSelector('.step-main');
      await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
        await page.reload(); await page.waitForSelector('.step-main');
            await page.locator('.step-row').nth(0).locator('.step-main').tap();
      await page.locator('.level-row').nth(1).tap(); await page.waitForSelector('.answer'); await page.waitForTimeout(300);
      for (let i = 0; i < 40; i++) {
        if (await page.locator(PAPER_Q).count()) break;
        const r = await page.evaluate(() => {
          const nx = [...document.querySelectorAll('.feedback button')].find((b) => /Next|See results/.test(b.textContent));
          if (nx) { nx.click(); return 'next'; }
          const no = [...document.querySelectorAll('.answer:not([disabled])')].find((b) => b.dataset.answer === 'no');
          if (no) { no.click(); return 'no'; }
          return 'none';
        });
        if (r === 'none') break;
        await page.waitForTimeout(250);
      }
      if (!(await page.locator(PAPER_Q).count())) failures.push(`${name}: Is it paper or cardboard? was not reached`);
      else {
        const opts = await page.locator('.answers .answer').all();
        for (const [k, o] of opts.entries()) {
          await o.scrollIntoViewIfNeeded();
          const hit = await o.evaluate((b) => { const r = b.getBoundingClientRect(); const h = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2); return { inside: r.bottom <= innerHeight + 0.5 && r.top >= 0, hit: !!h && b.contains(h) }; });
          if (!hit.inside || !hit.hit) failures.push(`${name}: option ${k + 1} is not reachable (${JSON.stringify(hit)})`);
        }
        const overflow = await page.evaluate(() => [...document.querySelectorAll('.app, .screen, .stage, .question, .sheet, .feedback')].filter((e) => ['hidden', 'clip'].includes(getComputedStyle(e).overflowY) && e.scrollHeight > e.clientHeight + 1 && !e.classList.contains('band')).map((e) => e.className));
        if (overflow.length) failures.push(`${name}: clipped content in ${overflow.join(', ')}`);
      }
      // A long reason scrolls by touch: the reason box is a scroller with no touch-action that blocks it.
      await page.goto(APP); await page.waitForSelector('.step-main');
      await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
        await page.reload(); await page.waitForSelector('.step-main');
            await page.locator('.step-row').nth(1).locator('.step-main').tap();
      await page.locator('.level-row').nth(2).tap(); await page.waitForSelector('.bin'); await page.waitForTimeout(300);
      await page.locator('.bin:not([disabled])').first().tap(); await page.waitForTimeout(300);
      await page.evaluate(() => {
        const r = document.querySelector('.feedback-reason');
        r.textContent = 'A long reason. '.repeat(40);
        window.dispatchEvent(new Event('resize'));
      });
      await page.waitForTimeout(400);
      const scroll = await page.evaluate(() => {
        const b = document.querySelector('.feedback-body');
        const before = b.scrollTop;
        b.scrollTop = 30;
        const chain = []; let e = b; while (e && e !== document.documentElement) { const cs = getComputedStyle(e); if (cs.touchAction === 'none') chain.push(e.className || e.tagName); e = e.parentElement; }
        const nx = [...document.querySelectorAll('.feedback button')].find((x) => /Next|See results/.test(x.textContent)).getBoundingClientRect();
        return { before, after: b.scrollTop, boxH: Math.round(b.clientHeight), max: b.style.maxHeight, blocked: chain, nextBottom: Math.round(nx.bottom), vh: innerHeight, fade: b.classList.contains('is-more') };
      });
      if (scroll.after <= 0) failures.push(`${name}: the long reason does not scroll`);
      if (scroll.blocked.length) failures.push(`${name}: touch-action none on ${scroll.blocked.join(', ')} blocks the reason's scroll`);
      if (scroll.nextBottom > scroll.vh + 0.5) failures.push(`${name}: Next is below the screen with a long reason (${scroll.nextBottom} of ${scroll.vh})`);
      console.log(`${name} WebKit: long reason box ${scroll.boxH}px, scrolled to ${scroll.after}px by script, Next ends at ${scroll.nextBottom} of ${scroll.vh}, fade ${scroll.fade}`);
    } finally {
      await context.close();
    }
  }
}


// ---- Round 9: each tutorial played to the end with real taps (WebKit, iPhone profiles) ----
// The coach's bubble text says which step is open; the step's control is tapped (page tap, not a script click). Skip is
// pressed at opts.skipAt (a step index) when given. opts.scrollBefore (a step index): the page is scrolled 100 px first.
const TUTORIAL_STEP = { 'quick-sort': 1, 'prep-sort': 2 }; // the coach tutorials (Learn the Rules is a walkthrough)
const TAP_PRIORITY = ['next', 'tool-', 'bin-', 'answer-'];

// The bubble text of a step as a pattern: ** is removed and {label} (the control's own label) matches any text.
function stepTextPattern(text) {
  const escape = (p) => p.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const body = text.replace(/\*\*/g, '').split('{label}').map(escape).join('.+');
  return new RegExp('^' + body + '$');
}

async function playTutorialWithTaps(browser, name, mode, opts, failures) {
  const { context, page } = await wkPage(browser, name, failures);
  const tag = `${name} ${mode}${opts.scrollBefore !== undefined ? ' (page scrolled before step ' + (opts.scrollBefore + 1) + ')' : ''}${opts.skipAt !== undefined ? ' (Skip at step ' + (opts.skipAt + 1) + ')' : ''}`;
  const guide = TUTORIALS[mode].guide;
  const patterns = guide.map((st) => ({ full: stepTextPattern(st.text), short: st.short ? stepTextPattern(st.short) : null }));
  const indexOf = (text) => patterns.findIndex((p) => p.full.test(text) || (p.short && p.short.test(text)));
  try {
    await page.locator('.step-row').nth(TUTORIAL_STEP[mode]).locator('.step-main').tap();
    await page.getByRole('button', { name: 'Try the example' }).tap();
    await page.waitForSelector('.coach-bubble', { timeout: 8000 }).catch(() => failures.push(`${tag}: no tutorial bubble`));
    let last = -1; let guard = 0; let done = false;
    while (guard++ < 40) {
      if (await page.getByRole('button', { name: 'Choose a level' }).count()) { done = true; break; }
      const bubble = page.locator('.coach-text');
      if (!(await bubble.count())) { await page.waitForTimeout(200); if (guard > 30) break; continue; }
      const text = (await bubble.first().textContent()).trim();
      const i = indexOf(text);
      if (i < 0) { failures.push(`${tag}: the bubble says something unexpected: ${text.slice(0, 60)}`); break; }
      if (i === last && guide[i].wait.type === 'event') { await page.waitForTimeout(300); if (++guard > 35) { failures.push(`${tag}: stuck at step ${i + 1}`); break; } continue; }
      if (opts.scrollBefore === i && last !== i) await page.evaluate(() => window.scrollBy(0, 100));
      if (opts.skipAt === i) {
        await page.getByRole('button', { name: 'Skip tutorial' }).tap().catch(() => failures.push(`${tag}: Skip tutorial could not be tapped at step ${i + 1}`));
        await page.waitForTimeout(300);
        if (await page.locator('.coach-bubble').count()) failures.push(`${tag}: Skip did not end the tutorial at step ${i + 1}`);
        done = true; break;
      }
      last = i;
      const st = guide[i];
      if (st.wait.type === 'timer') { await page.waitForTimeout(st.wait.ms + 400); continue; }
      // A "read this" step (round 10): the bubble's Next moves on.
      if (st.wait.type === 'next') { await page.locator('.coach-next').tap(); await page.waitForTimeout(300); continue; }
      const names = st.targets.filter((t) => t !== 'item');
      const tapName = TAP_PRIORITY.map((p) => names.find((n) => n === p || (p.endsWith('-') && n.startsWith(p)))).find(Boolean) ?? names[names.length - 1];
      if (!tapName) { failures.push(`${tag}: step ${i + 1} has no control to tap`); break; }
      const target = page.locator(`[data-guide="${tapName}"]`).first();
      await target.tap({ timeout: 4000 }).catch((e) => failures.push(`${tag}: step ${i + 1}: tapping ${tapName} failed (${e.message.split('\n')[0]})`));
      await page.waitForTimeout(450);
    }
    if (!opts.skipAt && !done) failures.push(`${tag}: the tutorial did not reach its end`);
    if (!opts.skipAt && done && !(await page.getByRole('button', { name: 'Choose a level' }).count())) failures.push(`${tag}: no completion screen`);
    console.log(`${tag}: ${opts.skipAt !== undefined ? 'Skip pressed' : done ? 'played to the end' : 'not finished'}`);
  } finally {
    await context.close();
  }
}

async function wkTutorials(browser, failures) {
  for (const name of WK_DEVICES) {
    // The coach tutorials only: Learn the Rules is a walkthrough (SPEC 15.4), not the coach.
    for (const mode of ['quick-sort', 'prep-sort']) {
      await playTutorialWithTaps(browser, name, mode, {}, failures);
      await playTutorialWithTaps(browser, name, mode, { scrollBefore: 1 }, failures);
    }
    // Skip at step 2 and at step 4 (the tutorials with four steps or more).
    for (const mode of ['prep-sort']) {
      for (const skipAt of [1, 3]) await playTutorialWithTaps(browser, name, mode, { skipAt }, failures);
    }
  }
}


// Round 9: during a tutorial step, a tap on a control that is not the step's target does nothing (the element decides),
// and Back leaves the tutorial without marking it seen.
async function wkWrongTapAndBack(browser, name, failures) {
  const { context, page } = await wkPage(browser, name, failures);
  const tag = `${name} quick-sort`;
  try {
    await page.evaluate(() => localStorage.removeItem('sortright.tutorials.v1'));
    await page.reload(); await page.waitForSelector('.step-main');
    await page.locator('.step-row').nth(1).locator('.step-main').tap();
    await page.getByRole('button', { name: 'Try the example' }).tap();
    await page.waitForSelector('.coach-bubble', { timeout: 8000 });
    await page.waitForTimeout(2400); // the first step is a short timer
    // The step asks for the Green Bin: a tap on Blue Bin must not answer it.
    await page.locator('[data-guide="bin-blue"]').first().tap({ force: true }).catch(() => {});
    await page.waitForTimeout(300);
    if (await page.locator('.feedback:not([hidden])').count()) failures.push(`${tag}: a wrong bin tap was answered`);
    if (!(await page.locator('.coach-bubble').count())) failures.push(`${tag}: the bubble went away after a wrong tap`);
    // Back (the band's arrow) leaves the tutorial, and the tutorial is not marked seen.
    await page.locator('.band .iconbtn').first().tap();
    await page.waitForTimeout(400);
    if (await page.locator('.coach-bubble').count()) failures.push(`${tag}: Back did not leave the tutorial`);
    const seen = await page.evaluate(() => JSON.parse(localStorage.getItem('sortright.tutorials.v1') ?? '{}')['quick-sort'] ?? false);
    if (seen) failures.push(`${tag}: Back marked the tutorial as seen`);
    console.log(`${name} WebKit: wrong bin tap ignored; Back left the tutorial unseen: ${!seen}`);
  } finally {
    await context.close();
  }
}

// The intro (the tutorial screen) at 375 x 667: the content starts under the band and Skip tutorial is on screen.
// Round 12: the band is one height on every screen (SPEC 16.4): Home, a level list, How to Play and a game.
async function checkBandHeights(browser, failures) {
  for (const [W, H] of [[300, 420], [360, 640], [390, 844], [1280, 800]]) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: 1, isMobile: W < 1000 });
    const page = await context.newPage();
    try {
      await openHome(page);
      await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
      await page.reload(); await page.waitForSelector('.step-main');
      const band = () => page.evaluate(() => Math.round(document.querySelector('.band').getBoundingClientRect().height * 10) / 10);
      const heights = { home: await band() };
      await page.locator('.step-row').nth(1).locator('.step-main').click();
      await page.waitForSelector('.level-screen');
      heights.levels = await band();
      await page.getByRole('button', { name: 'How to Play' }).click();
      await page.waitForSelector('.tutorial-screen');
      heights.howToPlay = await band();
      await page.getByRole('button', { name: 'Back', exact: true }).click();
      await page.waitForSelector('.level-screen');
      await page.getByRole('button', { name: 'Back to Home' }).first().click();
      await page.waitForSelector('.step-main');
      await page.locator('.step-row').nth(1).locator('.step-main').click();
      await page.waitForSelector('.level-screen');
      await page.locator('.level-row').nth(0).click();
      await page.waitForSelector('.band-row');
      await page.waitForTimeout(300);
      heights.game = await band();
      const values = Object.values(heights);
      if (new Set(values).size !== 1) failures.push(`${W}x${H}: the band is not one height (${JSON.stringify(heights)})`);
      else console.log(`${W}x${H}: the band is ${values[0]} px on every screen`);
    } finally {
      await context.close();
    }
  }
}

async function checkTutorialIntro(browser, failures) {
  const context = await browser.newContext({ viewport: { width: 375, height: 667 }, deviceScaleFactor: 1, isMobile: true });
  const page = await context.newPage();
  try {
    for (const [step, mode] of [[1, 'quick-sort'], [2, 'prep-sort'], [0, 'ask-questions']]) {
      await openHome(page);
      await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({})));
      await page.reload(); await page.waitForSelector('.step-main');
      await page.locator('.step-row').nth(step).locator('.step-main').click();
      await page.waitForSelector('.tutorial-screen');
      const m = await page.evaluate(() => {
        const band = document.querySelector('.band').getBoundingClientRect();
        const first = document.querySelector('.tutorial-description').getBoundingClientRect();
        const skip = [...document.querySelectorAll('button')].find((b) => b.textContent.trim() === 'Skip Tutorial').getBoundingClientRect();
        return { gap: first.top - band.bottom, skipBottom: skip.bottom, vh: innerHeight };
      });
      // SPEC 15.4: the content starts 24 px under the band (about 26 px measured with the screen's gap).
      if (m.gap > 28) failures.push(`375x667 intro ${mode}: ${Math.round(m.gap)}px of empty space under the band`);
      if (m.skipBottom > m.vh + 0.5) failures.push(`375x667 intro ${mode}: Skip tutorial is below the screen (${Math.round(m.skipBottom)} of ${m.vh})`);
    }
  } finally {
    await context.close();
  }
}

// Round 13: each step's level list fits the screen without scrolling (How to Play included), at every size but 300x420.
const LIST_FIT_SIZES = [[360, 640], [375, 667], [390, 660], [390, 844], [1280, 800]];
async function checkLevelListsFit(browser, failures) {
  for (const [W, H] of LIST_FIT_SIZES) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W >= 1000 ? 1 : 2, isMobile: W < 1000 });
    const page = await context.newPage();
    try {
      await openHome(page);
      await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
      for (let step = 0; step < 3; step++) {
        await page.goto(APP);
        await page.waitForSelector('.step-main');
        await page.locator('.step-row').nth(step).locator('.step-main').click();
        await page.waitForSelector('.tutorial-row');
        await page.waitForTimeout(300);
        const m = await page.evaluate(() => ({ h: document.documentElement.scrollHeight, vh: innerHeight }));
        if (m.h > m.vh + 1) failures.push(`${W}x${H} step ${step + 1} level list scrolls ${m.h - m.vh}px (must fit ${m.vh}px)`);
      }
    } finally {
      await context.close();
    }
  }
}

async function run() {
  let browser;
  try {
    browser = await chromium.launch({ channel: 'chrome' });
  } catch {
    browser = await chromium.launch();
  }
  const failures = [];
  const report = [];
  for (const [W, H] of SIZES) {
    const context = await browser.newContext({ viewport: { width: W, height: H }, deviceScaleFactor: W >= 1000 ? 1 : 2, isMobile: W < 1000 });
    const page = await context.newPage();
    await openHome(page);
    // Tutorials seen (so the level list opens directly, as a returning player's would).
    await page.evaluate(() => localStorage.setItem('sortright.tutorials.v1', JSON.stringify({ 'ask-questions': true, 'quick-sort': true, 'prep-sort': true })));
    for (const state of ['today', 'done']) {
      if (state === 'done') {
        await page.evaluate(() => {
          const d = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
          localStorage.setItem('sortright.daily.v1', JSON.stringify({ day: d, score: 20, correct: 3, total: 5, marks: [true, true, false, true, false] }));
        });
      } else {
        await page.evaluate(() => localStorage.removeItem('sortright.daily.v1'));
      }
      await page.goto(APP);
      await page.waitForSelector('.step-main');
      await page.waitForTimeout(600);
      const v = await page.evaluate(PAGE_CHECK);
      const tag = `${W}x${H} ${state}`;
      report.push({ tag, v });
      if (v.scrollW !== v.viewportW) failures.push(`${tag}: sideways scroll ${v.scrollW} vs ${v.viewportW}`);
      // Home fits without scrolling (ui-fluid): the page is no taller than the screen.
      if (v.scrollH > v.viewportH + 1) failures.push(`${tag}: Home scrolls ${v.scrollH - v.viewportH}px (must fit ${v.viewportH}px)`);
      if (v.overlaps.length) failures.push(`${tag}: text boxes overlap: ${v.overlaps.join('; ')}`);
      if (v.outside.length) failures.push(`${tag}: outside its card: ${v.outside.join('; ')}`);
      if (v.short) {
        // One row (short screens): a 44 px action row, the same 16 px padding top and bottom.
        if (Math.abs(v.actionH - 44) > 0.5) failures.push(`${tag}: one-row action ${v.actionH}px (44)`);
        if (Math.abs(v.padT - v.padB) > 1) failures.push(`${tag}: one-row card padding top ${v.padT} bottom ${v.padB}`);
        if (Math.abs(v.padT - 16) > 1) failures.push(`${tag}: one-row card padding ${v.padT}px (16)`);
      } else {
        if (Math.abs(v.descToActions - 12) > 1) failures.push(`${tag}: description to action row ${v.descToActions}px (12)`);
        if (Math.abs(v.actionH - 56) > 0.5) failures.push(`${tag}: action row ${v.actionH}px (56)`);
        const pads = [v.padT, v.padB, v.padL, v.padR];
        if (Math.max(...pads) - Math.min(...pads) > 1) failures.push(`${tag}: padding ${pads.join('/')} not equal`);
        if (v.playWidth !== null && Math.abs(v.playWidth - v.contentW) > 1) failures.push(`${tag}: Play ${v.playWidth}px, content ${v.contentW}px`);
      }
      if (v.compactOverflow) failures.push(`${tag}: the one-line result is cut off`);
      if (v.replayInside === false) failures.push(`${tag}: Replay outside the card`);
      // Short screens (460 px tall or less): the lead card is one row (ui-fluid, 16.4).
      if (v.short && !v.oneRow) failures.push(`${tag}: short screen but the lead card is not one row`);
      for (const t of v.floorText) failures.push(`${tag}: body text below 14 px: ${t}`);
      for (const t of v.floorTargets) failures.push(`${tag}: tap target below 44 px: ${t}`);
      // The lead title and description: 4 px between their text boxes, and no touching (the visible gap is positive).
      if (!v.short && Math.abs(v.titleBoxGap - 4) > 0.5) failures.push(`${tag}: lead title to description box gap ${v.titleBoxGap}px (4)`);
      if (!v.short && (v.titleGap === null || v.titleGap <= 0)) failures.push(`${tag}: lead title and description touch (visible gap ${v.titleGap}px)`);
      for (const r of v.rows) {
        if (r.gap !== null && Math.abs(r.gap - 8) > 1) failures.push(`${tag}: visible gap ${r.gap}px (8) in ${r.text}`);
        if (r.insets) {
          if (Math.abs(r.insets.left - 10) > 1) failures.push(`${tag}: badge inset ${r.insets.left}px (10) in ${r.text}`);
          if (Math.abs(r.insets.right - 10) > 1) failures.push(`${tag}: play inset ${r.insets.right}px (10) in ${r.text}`);
          if (Math.abs(r.insets.gap - 14) > 1) failures.push(`${tag}: badge to text gap ${r.insets.gap}px (14) in ${r.text}`);
          if (Math.abs((r.insets.padTop - r.insets.padBottom) - 2) > 1) failures.push(`${tag}: row padding top ${r.insets.padTop} minus bottom ${r.insets.padBottom} is not 2 in ${r.text}`);
        }
      }
      if (v.book && v.book.insets) {
        const b = v.book.insets;
        if (Math.abs(b.left - 10) > 1) failures.push(`${tag}: book icon inset ${b.left}px (10)`);
        if (Math.abs(b.right - 10) > 1) failures.push(`${tag}: book progress bar inset ${b.right}px (10)`);
        if (Math.abs(b.gap - 14) > 1) failures.push(`${tag}: book icon to text gap ${b.gap}px (14)`);
        if (Math.abs((b.padTop - b.padBottom) - 2) > 1) failures.push(`${tag}: book row padding top ${b.padTop} minus bottom ${b.padBottom} is not 2`);
      }
      if (v.book && v.book.gap !== null && Math.abs(v.book.gap - 6) > 1) failures.push(`${tag}: book visible gap ${v.book.gap}px (6)`);
      if (shotsDir) await page.screenshot({ path: join(shotsDir, `home-${state}-${W}x${H}.png`) });
    }
    // Lead-card heights match between the two states at this width.
    const [today, done] = report.slice(-2).map((r) => r.v);
    if (Math.abs(today.cardH - done.cardH) > 0.5) failures.push(`${W}x${H}: lead cards differ in height (${today.cardH} / ${done.cardH})`);
    // The level list and its visible gap (8 px, round 13).
    await page.evaluate(() => localStorage.removeItem('sortright.daily.v1'));
    await page.goto(APP);
    await page.waitForSelector('.step-main');
    await page.locator('.step-main').first().click();
    await page.waitForSelector('.level-row');
    const levels = await page.evaluate(LEVEL_CHECK);
    for (const r of levels) if (Math.abs(r.gap - 8) > 1) failures.push(`${W}x${H} levels: visible gap ${r.gap}px (8) in ${r.text}`);
    await context.close();
    // Short screens: the quick-sort screens fit without scrolling.
    if (H <= 460) await checkWhichBin(browser, W, H, failures);
    if (W === 300 && H === 420) await checkShortScreens(browser, failures);
    if (W === 390 && H === 844) await checkResultNext(browser, failures);
    if (H > 460 && W !== 1280) await checkLearnTall(browser, W, H, failures);
    if (H > 460 && W === 1280) await checkLearnTall(browser, W, H, failures);
    if (W === 390 && H === 844) await checkTallWhichBin(browser, W, H, failures);
  }
  await checkVisibleHeight(browser, failures);
  await checkTutorialIntro(browser, failures);
  await checkBandHeights(browser, failures);
  await checkLevelListsFit(browser, failures);
  await browser.close();
  // WebKit (the iPhone profiles): its own browser, so a missing install is reported as such.
  let wk = null;
  if (!noWebkit) try { wk = await webkit.launch(); } catch (e) { failures.push('WebKit is not installed (run: npx playwright install webkit): ' + e.message.split('\n')[0]); }
  if (wk) { await wkRun(wk, failures); await wkTutorials(wk, failures); for (const name of WK_DEVICES) await wkWrongTapAndBack(wk, name, failures); await wk.close(); }
  for (const { tag, v } of report) {
    console.log(`${tag}: card ${v.cardH}px, padding ${v.padT}/${v.padB}/${v.padL}/${v.padR}, gap ${v.descToActions}, Play ${v.playWidth}/${v.contentW}, title gap ${v.titleGap}, rows ${v.rows.map((r) => `${r.text} ${r.gap} [${r.insets?.left}/${r.insets?.right}]`).join(', ')}, book [${v.book?.insets?.left}/${v.book?.insets?.right}], scroll ${v.scrollW}/${v.viewportW}${v.short && v.compactShort !== undefined && tag.endsWith("done") ? `, one-line ${v.compactShort ? "short" : "full"}` : ""}`);
  }
  if (failures.length) {
    console.log(`\nFAILED (${failures.length}):\n  ${failures.join('\n  ')}`);
    process.exit(1);
  }
  console.log('\nAll Home layout checks pass.');
}

run().catch((e) => {
  console.error(e);
  process.exit(1);
});
