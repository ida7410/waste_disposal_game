// Menu screens: home, tutorial, level picker, end-of-level summary, load error.
import { el, mount } from './dom.js';
import { band, pageLede, segmentBar } from './band.js';
import { pointsCoinSvg, flameSvg, flagSvg } from './icons.js';
import { percent, levelHeading } from './text.js';
import { starsEl } from './stars.js';
import { balanceText, reviewLabel } from './text.js';

// The three steps, in the order Home shows them (SPEC.md 4). Only the names are for
// players; the ids are stored in results and progress.
export const MODES = [
  { id: 'ask-questions', name: 'Step 1: Learn the Rules', blurb: 'Learn the questions that sort anything.', ready: true },
  { id: 'quick-sort', name: 'Step 2: Which Bin?', blurb: 'Test yourself: apply the rules fast.', ready: true },
  { id: 'prep-sort', name: 'Step 3: Bin Day', blurb: 'Do it for real: get the item ready, then bin it.', ready: true },
];

/**
 * Home. The streak line is filled in once the server answers (showStreakLine), so Home never waits.
 * steps: one card per step, with its next level (or "All cleared") and onOpen / onPlay.
 * onProfile: show a Profile button (once the player has said OK to saving online).
 * onLeaderboard: show the general leaderboards (online only).
 * startHere: label Step 1 "Start here" (no progress yet). Nothing is locked.
 * lead: the card at the top, { kicker, text, primary: { label, onClick }, secondary?: { label, onClick } } or null.
 */
const SPARKLE = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z" fill="currentColor"/></svg>';
const FLAME = flameSvg();
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>';
const TROPHY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4h10v4a5 5 0 0 1-10 0z" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"/><path d="M7 6H4v1a3 3 0 0 0 3 3M17 6h3v1a3 3 0 0 1-3 3M12 13v4M8 20h8M9 17h6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
const PERSON = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="4" fill="none" stroke="currentColor" stroke-width="2"/><path d="M4 21c0-4 3.6-6.5 8-6.5s8 2.5 8 6.5" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
// Sort My Item (SPEC 17.7b): a bin with a question mark.
const SORT_ITEM = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14l-1.3 13a1.5 1.5 0 0 1-1.5 1.4H7.8a1.5 1.5 0 0 1-1.5-1.4zM3.5 7h17M9.5 7V4.5h5V7" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round" stroke-linecap="round"/><path d="M10.3 11.6a1.8 1.8 0 1 1 2.5 1.6c-.5.3-.8.7-.8 1.2v.4" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1" fill="currentColor"/></svg>';
const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" fill="var(--color-brand-soft)" stroke="var(--color-brand)" stroke-width="2"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20" fill="none" stroke="var(--color-brand)" stroke-width="2"/></svg>';

/**
 * Home as drawn in the U3 reference (SPEC 16.4): the band with the streak and points pills,
 * one lead card with the only gold button, the three steps as stacked rows, the Sorting
 * book row, and the links. Its rows show numbers; the progress bar and the play button
 * for the recommended level are part of each row.
 */
export function renderHome(root, { steps, onOpen, onPlay, onProfile = null, onLeaderboard = null, onBook = null, onSortMyItem = null, startHere = false, lead = null, book = null }) {
  // After the rows are drawn: if "Start here" would wrap, it takes the count's place on the name line (and again on resize).
  const streakPill = el('span', { class: 'pill streak-pill', hidden: true }, el('span', { html: FLAME }), el('span', { class: 'streak-text' }));
  // The points pill opens Profile at the points card (round 5): a 44 px tap area, named by showPoints.
  const pointsPill = el('button', {
    class: 'pill gold points-pill', type: 'button', hidden: true, disabled: !onProfile,
    onclick: onProfile ? () => onProfile({ focus: 'points' }) : null,
  }, el('span', { html: SPARKLE }), el('span', { class: 'points-text' }));
  // Measured once the layout and the fonts are in: the chip and Replay depend on the real widths.
  requestAnimationFrame(() => fitHomeRows(root));
  document.fonts?.ready?.then(() => fitHomeRows(root));
  mount(root, el('div', { class: 'screen menu home' },
    band({
      title: 'Sortify',
      pills: [streakPill, pointsPill],
    }),
    pageLede('Practise sorting household waste the Toronto way.'),
    // The lead card has one structure for both states: title, one line of detail, one action row (the gold Play, or the
    // marks and the Replay button). Same height in both states.
    lead ? el('section', { class: `tile lead-card${lead.marks ? ' is-plain' : ''}`, 'aria-label': 'Next up' },
      el('h3', { class: 'lead-text' }, lead.title),
      el('p', { class: 'lead-sub' }, lead.subtitle),
      lead.compact ? el('p', { class: 'lead-compact', 'aria-hidden': 'true' },
        el('span', { class: 'lead-done' }, lead.compact.done),
        el('span', { class: 'lead-rest' }, lead.compact.rest),
        el('span', { class: 'lead-rest-short' }, lead.compact.short)) : null,
      // Resume and Start Over share one row (is-pair), so the row keeps the card's one fixed height.
      el('div', { class: `actions${lead.marks ? ' lead-row' : ''}${lead.primary && lead.secondary ? ' is-pair' : ''}` },
        lead.marks ? marksRow(lead.marks) : null,
        lead.primary
          ? el('button', { class: 'btn gold', type: 'button', onclick: lead.primary.onClick },
            el('span', { html: PLAY }), el('span', { class: 'btn-label' }, lead.primary.label))
          : null,
        // Start Over beside Resume: the ↺ icon alone in a square as tall as Resume, its name as label and tooltip.
        lead.primary && lead.secondary
          ? el('button', { class: 'btn btn-replay is-icon-only', type: 'button', title: lead.secondary.label, 'aria-label': lead.secondary.label, onclick: lead.secondary.onClick },
            el('span', { class: 'btn-icon', 'aria-hidden': 'true', html: RETRY }))
          // Replay is a smaller outline button (44 px); on the done card it sits at the right of the marks.
          : lead.secondary
          ? el('button', { class: 'btn btn-replay', type: 'button', title: lead.secondary.label, onclick: lead.secondary.onClick },
            el('span', { class: 'btn-icon', 'aria-hidden': 'true', html: RETRY }),
            ...(lead.secondary.short
              ? [el('span', { class: 'btn-long' }, lead.secondary.label), el('span', { class: 'btn-short' }, lead.secondary.short)]
              : [lead.secondary.label]))
          : null,
        lead.link
          ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: lead.link.onClick }, lead.link.label)
          : null)) : null,
    el('h2', { class: 'home-label' }, 'Practice'),
    el('ul', { class: 'step-list', role: 'list' }, steps.map((s, i) => el('li', { class: `tile step-row${s.recommended ? ' is-recommended' : ''}` },
      // The row's own tap target opens the step's level list (SPEC.md 16.4, 17.5).
      el('button', {
        class: 'step-main', type: 'button', disabled: !s.ready,
        onclick: s.ready ? () => onOpen(s.id) : null,
      },
      el('span', { class: 'step-badge' }, String(i + 1)),
      el('span', { class: 'step-body' },
        el('span', { class: 'step-name' }, el('span', { class: 'step-title' }, s.name.replace(/^Step \d: /, '')),
          el('small', { class: 'step-count-label' }, `${s.done} of ${s.total}`),
          startHere && i === 0 ? el('span', { class: 'start-chip' }, el('span', { class: 'start-flag', 'aria-hidden': 'true', html: flagSvg(12) }), el('span', { class: 'start-text' }, 'Start Here')) : null),
        el('span', { class: 'step-line' }, s.next ? s.next.line : s.allClearedText))),
      // The recommended level's play button sits inside the row, on the right.
      s.next
        ? el('button', {
          class: 'play-sm', type: 'button', 'aria-label': `Play ${s.next.label}`,
          onclick: () => onPlay(s.id, s.next.level),
        }, el('span', { html: PLAY }))
        : null))),
    book ? el('button', { class: 'tile book-row', type: 'button', onclick: onBook },
      el('span', { html: BOOK }),
      el('span', { class: 'book-text' }, el('span', { class: 'book-title' }, 'Sorting Book'), el('span', { class: 'meta' }, book.text)),
      el('span', { class: 'bookbar' }, el('b', { style: { width: `${book.percent}%` } }))) : null,
    el('div', { class: 'links' },
      onSortMyItem ? el('button', { class: 'link', type: 'button', onclick: onSortMyItem }, el('span', { html: SORT_ITEM }), el('span', {}, 'Sort My Item')) : null,
      onLeaderboard ? el('button', { class: 'link', type: 'button', onclick: onLeaderboard }, el('span', { html: TROPHY }), el('span', {}, 'Leaderboards')) : null,
      onProfile ? el('button', { class: 'link', type: 'button', onclick: onProfile }, el('span', { html: PERSON }), el('span', {}, 'Profile')) : null)));
}

// Today's five items on the done card: a tick for right, an arrow for try again (project icons, 24 px).
const CROSS = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>';
const TICK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const RETRY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12a7 7 0 1 0 2.1-5M5 4v4h4" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';

export function marksRow(marks) {
  const right = marks.filter(Boolean).length;
  return el('ol', { class: 'marks-row', 'aria-label': `${right} of ${marks.length} right` },
    marks.map((ok) => el('li', { class: `mark ${ok ? 'is-right' : 'is-try'}`, 'aria-label': ok ? 'right' : 'not right', html: ok ? TICK : CROSS })));
}

/**
 * Start Here (SPEC 16.4b): the chip stays on the title line after the count. When the flag and the words don't fit there,
 * the chip shows the flag only (the words stay for screen readers). Measured on the drawn row, so it follows any width.
 */
/**
 * A level's meta line ("Not played yet · 12 items"): when it wraps, the dots go, so a line never starts or ends with "·".
 */
export function fitLevelMeta(root) {
  for (const meta of root.querySelectorAll('.level-meta')) {
    meta.classList.remove('is-wrapped');
    const first = meta.querySelector('.level-item');
    if (!first) continue;
    if (meta.getBoundingClientRect().height > first.getBoundingClientRect().height + 2) meta.classList.add('is-wrapped');
  }
  if (!window.__fitLevelMeta) {
    window.__fitLevelMeta = true;
    window.addEventListener('resize', () => { const list = document.querySelector('.level-screen'); if (list) fitLevelMeta(list); });
  }
}

/** A hyphenated word stays on one line ("mix-ups" is not split at its hyphen). Text is set as text nodes only. */
function keepHyphenWordsWhole(text) {
  return text.split(/(\s+)/).map((w) => (w && !/^\s+$/.test(w) && w.includes('-') ? el('span', { class: 'nobreak' }, w) : w));
}

export function fitStartChips(root) {
  for (const row of root.querySelectorAll('.step-row')) {
    const chip = row.querySelector('.start-chip');
    if (!chip) continue;
    const play = row.querySelector('.play-sm');
    chip.classList.remove('is-icon-only');
    chip.style.display = '';
    // The chip must end before the play button, with a gap (the text column's real right edge).
    const gap = 8;
    const limit = (play ? play.getBoundingClientRect().left : row.getBoundingClientRect().right) - gap;
    const fits = () => chip.getBoundingClientRect().right <= limit + 0.5;
    if (!fits()) chip.classList.add('is-icon-only');
    if (!fits()) chip.style.display = 'none';
  }
}

/**
 * Replay on the Done for Today card: the words when they fit in the action row, else the ↺ icon alone (44 px, with its
 * name as a label and a tooltip). It never sticks out of the card.
 */
export function fitReplay(root) {
  const btn = root.querySelector('.lead-card .btn-replay');
  if (!btn) return;
  const row = btn.closest('.actions');
  btn.classList.remove('is-icon-only');
  btn.removeAttribute('aria-label');
  const overflows = () => btn.scrollWidth > btn.clientWidth + 1 || (row && row.scrollWidth > row.clientWidth + 1);
  // On short screens (460 px tall or less) Replay is the icon alone; otherwise only when the words don't fit.
  const short = globalThis.matchMedia?.('(max-height: 460px)').matches;
  // Start Over beside Resume (is-pair) is built as the icon alone and is left as it is.
  if (row?.classList.contains('is-pair')) return;
  if (short || overflows()) {
    btn.classList.add('is-icon-only');
    btn.setAttribute('aria-label', btn.title || 'Replay');
  }
}

/** Fits the rows that depend on width (Start Here, Replay); run after layout and on resize. */
/**
 * The one-line Done card (short screens): the full line ("· 3 of 5 · Next in 2 h") when it fits in the text box, else
 * the short one ("· 3 of 5 · 2 h"). The line is never cut off with an ellipsis at the phone widths.
 */
export function fitLeadCompact(root) {
  const line = root.querySelector('.lead-card .lead-compact');
  if (!line) return;
  line.classList.remove('is-short');
  if (line.scrollWidth > line.clientWidth + 1) line.classList.add('is-short');
}

export function fitHomeRows(root) {
  if (!root?.isConnected) return;
  fitStartChips(root);
  fitReplay(root);
  fitLeadCompact(root);
  if (!window.__fitHomeRows) {
    window.__fitHomeRows = true;
    window.addEventListener('resize', () => { const home = document.querySelector('.screen.home'); if (home) fitHomeRows(home); });
  }
}

/** The Sortify points balance, next to the streak on Home (SPEC.md 17.2). */
export function showPoints(root, balance) {
  const pill = root.querySelector('.points-pill');
  if (!pill) return;
  pill.querySelector('.points-text').textContent = String(balance ?? '');
  pill.setAttribute('aria-label', typeof balance === 'number' ? `Sortify points: ${balance}, open Profile` : 'Sortify points');
  pill.hidden = typeof balance !== 'number';
}

/** Fill in the daily streak on Home, if it is still showing. */
export function showStreakLine(root, streak) {
  const pill = root.querySelector('.streak-pill');
  if (!pill) return;
  const n = streak?.current ?? 0;
  pill.querySelector('.streak-text').textContent = `${n} ${n === 1 ? 'day' : 'days'}`;
  pill.hidden = n === 0;
  // The done card shows the same streak, as a line (SPEC 17.1).
  const line = root.querySelector('.done-streak');
  if (line) {
    line.textContent = `Daily streak: ${n} ${n === 1 ? 'day' : 'days'} · `;
    line.hidden = n === 0;
  }
}





// ---- Tutorial introduction ----

export function renderTutorial(root, { tutorial, onStart, onSkip, onBack }) {
  mount(root, el('div', { class: 'screen menu tutorial-screen' },

    band({ title: `${tutorial.band}: How to Play`, back: { label: 'Back', onClick: onBack } }),

    el('div', { class: 'tutorial-content' },

      el('p', { class: 'hero-sub tutorial-description' }, tutorial.description),

      el('section', { class: 'tutorial-panel' },
        el('h2', {}, 'The rules'),

        el('ul', { class: 'tutorial-rule-list', role: 'list' },
          tutorial.rules.map((rule) =>
            el('li', {},
              el('span', {
                class: 'tutorial-rule-mark',
                'aria-hidden': true
              }, '✓'),
              el('span', {}, rule)
            )
          )
        )
      ),

      el('section', { class: 'tutorial-panel tutorial-example' },
        el('h2', {}, 'Your first try'),
        el('p', {}, tutorial.exampleIntro)
      ),

      el('div', { class: 'actions tutorial-actions' },

        el('button', {
          class: 'btn btn-primary',
          type: 'button',
          onclick: onStart
        }, 'Try the example'),

        el('button', {
          class: 'btn btn-ghost',
          type: 'button',
          onclick: onSkip
        }, 'Skip Tutorial')
      )
    )
  ));
}


// ---- Tutorial completion ----

export function renderTutorialComplete(root, {
  tutorial,
  path = null,
  onBack,
  onContinue,
  onReplay,
  onHome
}) {
  // Learn the Rules shows the path its example took (each question and its answer, then the bin), SPEC 15.4.
  const pathList = path
    ? el('ol', { class: 'tc-path' },
      ...path.lines.map((l) => el('li', {}, el('span', {}, l.question), el('strong', {}, `${l.answer} ✓`))),
      el('li', { class: 'tc-bin' }, el('span', {}, 'The bin'), el('strong', {}, path.bin)))
    : null;

  mount(root, el('div', { class: 'screen menu tutorial-screen tutorial-complete' },

    // The back arrow returns to the screen the tutorial was opened from (SPEC 16.4b).
    band({ title: tutorial.name, back: { label: 'Back', onClick: onBack } }),

    el('section', { class: 'tc-card' },
      el('h1', { class: 'tc-title', tabindex: '-1', 'data-autofocus': true }, 'Tutorial Complete!'),
      el('p', { class: 'tc-sub' }, path
        ? `The path the ${path.itemName.toLowerCase()} took:`
        : 'Great work! You finished the example and learned the basics.'),
      pathList),

    el('div', { class: 'actions tutorial-actions' },
      el('button', { class: 'btn btn-primary', type: 'button', onclick: onContinue }, 'Choose a Level'),
      el('button', { class: 'btn', type: 'button', onclick: onReplay }, 'Replay Tutorial'),
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onHome }, 'Home'))
  ));
}


// ---- Level selection ----

export function renderLevels(root, {
  modeName,
  title = null,
  tag = null,
  starsEarned = null,
  starsMax = null,
  unit = 'Level',
  levels,
  onPick,
  onBack,
  onTutorial
}) {
  // One star icon after the count (SPEC 17.6): "0 of 12 ★".
  const pills = starsMax === null ? [] : [el('span', { class: 'pill pill-stars' }, `${starsEarned} of ${starsMax} `, el('span', { class: 'pill-star', html: STAR_SVG }))];
  // Each row has the Home step row's structure: badge | name and one meta line | play button (proposals-3.html, frame 1).
  requestAnimationFrame(() => fitLevelMeta(root));
  document.fonts?.ready?.then(() => fitLevelMeta(root));
  mount(root, el('div', { class: 'screen menu level-screen' },
    band({ title: title ?? modeName, back: { label: 'Back to Home', onClick: onBack }, pills }),
    tag ? pageLede(tag) : null,

    el('ul', { class: 'level-list', role: 'list' }, levels.map((l, i) => {
      const open = l.count > 0;
      const meta = [];
      if (l.best != null) meta.push(el('span', { class: 'level-stars' }, starsEl(l.stars, 15)));
      meta.push(el('span', { class: 'level-item' }, l.best == null ? 'Not played yet' : `Best ${percent(l.best)}`));
      meta.push(el('span', { class: 'level-item' }, `${l.count} items`));
      const parts = [];
      // Each dot stays with the item after it, so a wrapped line never starts with "·".
      meta.forEach((m, k) => {
        if (k > 0) parts.push(el('span', { class: 'level-dot', 'aria-hidden': 'true' }, '·'));
        parts.push(m);
      });
      return el('li', {},
        el('button', {
          class: `tile level-row${l.recommended ? ' is-recommended' : ''}${l.cleared ? ' is-cleared' : ''}`,
          type: 'button',
          disabled: !open,
          onclick: open ? () => onPick(l.level) : null,
        },
        el('span', { class: `level-badge${l.cleared ? ' is-done' : ''}`, 'aria-hidden': 'true' },
          l.cleared ? el('span', { html: CHECK_SVG }) : String(i + 1)),
        el('span', { class: 'level-body' },
          el('span', { class: 'level-title' },
            el('span', { class: 'level-name' }, ...keepHyphenWordsWhole(l.name)),
            // The green border marks the recommended level (round 13); screen readers hear it here.
            l.recommended ? el('span', { class: 'sr-only' }, ', Recommended') : null),
          el('span', { class: 'level-meta' }, ...parts)),
        el('span', { class: `level-play${l.recommended ? ' is-solid' : ''}`, 'aria-hidden': 'true', html: PLAY })));
    })),

    // A tile like the level rows (SPEC 16.4, level list): badge, name, one meta line, a chevron. One button.
    el('button', { class: 'tile level-row tutorial-row', type: 'button', onclick: onTutorial },
      el('span', { class: 'tutorial-badge', 'aria-hidden': 'true', html: PLAY_CIRCLE_SVG }),
      el('span', { class: 'level-body' },
        el('span', { class: 'level-title' }, el('span', { class: 'level-name' }, 'How to Play')),
        el('span', { class: 'level-meta' }, 'Replay the tutorial · about 1 min')),
      el('span', { class: 'tutorial-chevron', 'aria-hidden': 'true', html: CHEVRON_SVG }))
  ));
}

const PLAY_CIRCLE_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="9" fill="none" stroke="currentColor" stroke-width="2"/><path d="M10 8.8v6.4l5.2-3.2z" fill="currentColor"/></svg>';
const CHEVRON_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"/></svg>';
const CHECK_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 12.5l4.5 4.5L19 7.5" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"/></svg>';

const STAR_SVG = '<svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2.6l2.85 5.9 6.5.85-4.75 4.5 1.2 6.45L12 17.2l-5.8 3.1 1.2-6.45-4.75-4.5 6.5-.85z" fill="#ffd166" stroke="#c99a2e" stroke-width="1.6" stroke-linejoin="round"/></svg>';


// A level's summary (SPEC.md 14.5, 17.5): the same lines as Today's sort (score, points, rank), then one row of buttons
// at the bottom of the result card (round 13), set by the level's best stars:
//   1 star or less: [Try Again]; 2 stars or more: [Next: …][↻]; the last level at 2 stars: [Finish the Course][↻].
// A practice run: [Try Again]. Under the card, "Practice Missed Items" when something was missed (not in practice),
// then "Back to Levels" (not for Today's sort), then a green "Return to Home" (round 13 fixes 6; not after Finish the Course, which already goes Home).
export function renderSummary(root, {
  summary,
  title,
  levelName = '',
  binLabel,
  stars = null,
  next = null,
  backLabel = 'Back to Levels',
  levelsButton = true,
  onPractice,
  onReplay,
  onLevels,
  onHome,
}) {
  const { accuracy, missed, practice } = summary;
  const iconBtn = (label, svg, onClick) => el('button', {
    class: 'btn btn-square', type: 'button', 'aria-label': label, title: label, onclick: onClick,
  }, el('span', { class: 'btn-icon', 'aria-hidden': 'true', html: svg }));
  const tryAgain = el('button', { class: 'btn btn-primary', type: 'button', onclick: onReplay }, 'Try Again');
  const replay = iconBtn('Try Again', RETRY, onReplay);
  let row;
  const finishCourse = !practice && (stars ?? 0) >= 2 && !next;
  if (practice || (stars ?? 0) < 2) row = [tryAgain];
  else if (next) row = [el('button', { class: 'btn btn-primary', type: 'button', onclick: next.onClick }, next.label), replay];
  else row = [el('button', { class: 'btn btn-primary', type: 'button', onclick: onHome }, 'Finish the Course'), replay];
  const practiceBtn = missed.length && !practice
    ? el('button', { class: 'btn btn-outline', type: 'button', onclick: onPractice }, 'Practice Missed Items')
    : null;
  // The ‹ in the band is easy to miss, so the level list gets its own button (not after Today's sort, which has no list).
  const levelsBtn = levelsButton
    ? el('button', { class: 'btn btn-outline', type: 'button', onclick: onLevels }, 'Back to Levels')
    : null;
  const homeBtn = finishCourse ? null : el('button', { class: 'btn btn-primary', type: 'button', onclick: onHome }, 'Return to Home');

  mount(root, el('div', { class: 'screen menu' },
    band({ title, back: { label: backLabel, onClick: onLevels } }),
    practice ? pageLede('Practice, Not Counted') : null,

    el('section', { class: 'tile sum' },
      stars === null ? null : el('div', { class: 'summary-stars' }, starsEl(stars, 40)),
      el('h1', { class: 'sum-heading', tabindex: '-1', 'data-autofocus': true },
        practice ? 'Practice Done' : levelHeading(accuracy, levelName)),
      ...sumMeta(summary),
      // The server's lines (points, streak, rank) follow when it has answered (showDailyLines).
      // Practice runs are never sent, so they get no box (its grey rows would wait forever).
      practice ? null : dailyLinesBox(),
      el('div', { class: 'sum-actions' }, row)
    ),

    worthAnotherLook(missed, binLabel, null),

    practiceBtn || levelsBtn || homeBtn ? el('div', { class: 'actions' }, practiceBtn, levelsBtn, homeBtn) : null));
}



// The count and score line, and "Nice!" when nothing was missed: every summary has them.
function sumMeta({ correct, total, score, missed }) {
  return [
    el('p', { class: 'sum-meta' }, `${correct} of ${total} right · Score ${score}`),
    missed.length ? null : el('p', { class: 'sum-nice' }, 'Every item in the right bin. Nice!'),
  ];
}

// Today's sort summary (SPEC.md 17.1): the lines fill in from the server (showDailyLines);
// Home is the main button, "Replay Today's Items" a small link.
export function renderDailySummary(root, { summary, binLabel, onHome, onReplay, onReview = null }) {
  const { missed } = summary;

  mount(root, el('div', { class: 'screen menu' },
    band({ title: "Today's Sort", back: { label: 'Back to Home', onClick: onHome } }),
    el('section', { class: 'tile sum' },
      // Today's five marks sit where a level's stars sit (round 7): the same marks as the Done for Today card.
      summary.marks?.length ? el('div', { class: 'sum-marks' }, marksRow(summary.marks)) : null,
      el('h1', { class: 'sum-heading', tabindex: '-1', 'data-autofocus': true }, 'Done for Today'),
      ...sumMeta(summary),
      // The other lines follow when the server has answered.
      dailyLinesBox()),

    worthAnotherLook(missed, binLabel, onReview),

    el('div', { class: 'actions' },
      el('button', { class: 'btn btn-primary', type: 'button', onclick: onHome }, 'Home'),
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onReplay }, "Replay Today's Items"))));
}

// "Worth another look": at most three missed items, then a link to the book (SPEC 17.7).
// At 460 px tall or less, one item only, so the buttons stay on screen (U3 follow-up).
function worthAnotherLook(missed, binLabel, onReview) {
  if (!missed.length) return null; // the cleared hero says it (sum-nice)
  const short = typeof window !== 'undefined' && window.matchMedia?.('(max-height: 460px)').matches;
  const shown = short ? 1 : 3;
  return el('section', { class: 'missed' },
    el('h2', {}, 'Worth another look'),
    el('ul', { class: 'missed-list', role: 'list' }, missed.slice(0, shown).map((it) =>
      el('li', { class: 'tile missed-item' },
        el('strong', {}, it.name),
        el('span', { class: 'missed-bin' }, ' → ', el('span', { class: 'nobreak' }, binLabel(it.bin))),
        el('p', {}, it.reason)))),
    missed.length > shown && onReview
      ? el('button', { class: 'btn-link', type: 'button', onclick: onReview }, `Review all ${missed.length} in your sorting book`)
      : null);
}

/** The lines under Today's sort's summary: strings, one line each. */
// A line is text, or { text, onClick } for a line that links somewhere (the nickname note to Profile).
export function showDailyLines(root, lines) {
  const box = root.querySelector('.daily-lines');
  if (!box) return;
  const rows = lines.map((line) => (typeof line === 'string' ? dailyLine(line)
    : el('p', { class: 'daily-line' }, el('button', { class: 'btn-link', type: 'button', onclick: line.onClick }, line.text))));
  // Only the lines there are (round 7): no blank rows, so the hero has no empty space under its content.
  box.classList.toggle('is-none', rows.length === 0);
  box.replaceChildren(...rows);
  box.removeAttribute('aria-busy');
}

const SUMMARY_ROWS = 3;
// The summary's line box, filled with skeleton rows until the server answers (loaders: layout-matched).
export function dailyLinesBox() {
  return el('div', { class: 'daily-lines', role: 'status', 'aria-busy': 'true', 'aria-label': 'Loading your result' },
    Array.from({ length: SUMMARY_ROWS }, () => el('p', { class: 'daily-line is-skeleton', 'aria-hidden': 'true' }, el('span', { class: 'skel-bar' }))));
}

// A "+N Sortify points" line gets the coin (SPEC 16.3: points use the sparkle, in gold).
function dailyLine(text) {
  if (/^(Couldn|Saving|That was|Today’s sort is already)/.test(text)) return el('p', { class: 'daily-line is-status' }, text);
  if (/^\+\d+ Sortify points?/.test(text)) {
    return el('p', { class: 'daily-line line-pts' }, el('span', { class: 'coin-mini', html: pointsCoinSvg(26) }), el('span', {}, text));
  }
  if (/^Daily streak/.test(text)) return el('p', { class: 'daily-line line-icon-row' }, el('span', { class: 'line-icon', html: FLAME }), el('span', {}, text));
  if (/^Rank:/.test(text)) return el('p', { class: 'daily-line line-icon-row' }, el('span', { class: 'line-icon', html: TROPHY }), el('span', {}, text));
  return el('p', { class: 'daily-line' }, text);
}

export function renderError(root, { onRetry }) {
  mount(root, el('div', { class: 'screen menu' },

    el('header', { class: 'hero' },
      el('h1', {
        class: 'hero-title',
        tabindex: '-1',
        'data-autofocus': true
      }, 'Couldn’t load the items'),

      el('p', { class: 'hero-sub' },
        'Check your connection and try again.'
      )
    ),

    el('div', { class: 'actions' },
      el('button', {
        class: 'btn btn-primary',
        type: 'button',
        onclick: onRetry
      }, 'Try Again')
    )
  ));
}