// Menu screens: home, tutorial, level picker, end-of-level summary, load error.
import { el, mount } from './dom.js';
import { band, segmentBar } from './band.js';
import { pointsCoinSvg } from './icons.js';
import { percent, summaryHeading } from './text.js';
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
const FLAME = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 .2 2 1 3 2 3.2C11 8 11 5 12 2z" fill="currentColor"/></svg>';
const PLAY = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4.5v15l12-7.5z" fill="currentColor"/></svg>';
const BOOK = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3H20v16H6.5A2.5 2.5 0 0 0 4 21.5z" fill="var(--color-brand-soft)" stroke="var(--color-brand)" stroke-width="2"/><path d="M4 21.5A2.5 2.5 0 0 1 6.5 19H20" fill="none" stroke="var(--color-brand)" stroke-width="2"/></svg>';

/**
 * Home as drawn in the U3 reference (SPEC 16.4): the band with the streak and points pills,
 * one lead card with the only gold button, the three steps as stacked rows, the Sorting
 * book row, and the links. Its rows show numbers; the progress bar and the play button
 * for the recommended level are part of each row.
 */
export function renderHome(root, { steps, onOpen, onPlay, onProfile = null, onLeaderboard = null, onBook = null, startHere = false, lead = null, book = null }) {
  const streakPill = el('span', { class: 'pill streak-pill', hidden: true }, el('span', { html: FLAME }), el('span', { class: 'streak-text' }));
  const pointsPill = el('span', { class: 'pill gold points-pill', hidden: true }, el('span', { html: SPARKLE }), el('span', { class: 'points-text' }));
  mount(root, el('div', { class: 'screen menu' },
    band({
      title: 'Sortify',
      tag: 'Practise sorting household waste the Toronto way.',
      pills: [streakPill, pointsPill],
    }),
    lead ? el('section', { class: 'tile lead-card', 'aria-label': 'Next up' },
      el('h3', { class: 'lead-text' }, lead.title),
      el('p', { class: 'lead-sub' }, lead.subtitle),
      lead.detail ? el('p', { class: 'lead-sub' }, lead.detail) : null,
      el('div', { class: 'actions' },
        lead.primary
          ? el('button', { class: 'btn gold', type: 'button', onclick: lead.primary.onClick },
            el('span', { html: PLAY }), lead.primary.label)
          : null,
        lead.secondary
          ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: lead.secondary.onClick }, lead.secondary.label)
          : null,
        lead.link
          ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: lead.link.onClick }, lead.link.label)
          : null)) : null,
    el('h2', { class: 'home-label' }, 'Practice'),
    el('ul', { class: 'step-list', role: 'list' }, steps.map((s, i) => el('li', { class: 'tile step-row' },
      // The row's own tap target opens the step's level list (SPEC.md 16.4, 17.5).
      el('button', {
        class: 'step-main', type: 'button', disabled: !s.ready,
        onclick: s.ready ? () => onOpen(s.id) : null,
      },
      el('span', { class: 'step-badge' }, String(i + 1)),
      el('span', { class: 'step-body' },
        el('span', { class: 'step-name' }, s.name.replace(/^Step \d: /, ''),
          startHere && i === 0 ? el('span', { class: 'start-chip' }, 'Start here') : null,
          el('small', {}, `${s.done} of ${s.total}`)),
        el('span', { class: 'step-line' },
          s.next ? el('span', {}, s.next.text) : el('span', {}, s.allClearedText),
          s.next ? starsEl(s.next.stars, 14) : starsEl(s.totalStars, 14)),
        el('span', { class: 'bar' }, el('b', { style: { width: `${s.total ? Math.round((100 * s.done) / s.total) : 0}%` } })))),
      // The recommended level's play button sits inside the row, on the right.
      s.next
        ? el('button', {
          class: 'play-sm', type: 'button', 'aria-label': `Play ${s.next.label}`,
          onclick: () => onPlay(s.id, s.next.level),
        }, el('span', { html: PLAY }))
        : null))),
    book ? el('button', { class: 'tile book-row', type: 'button', onclick: onBook },
      el('span', { html: BOOK }),
      el('span', { class: 'book-text' }, el('span', { class: 'book-title' }, 'Sorting book'), el('span', { class: 'meta' }, book.text)),
      el('span', { class: 'bookbar' }, el('b', { style: { width: `${book.percent}%` } }))) : null,
    el('div', { class: 'links' },
      onLeaderboard ? el('button', { class: 'link', type: 'button', onclick: onLeaderboard }, 'Leaderboards') : null,
      onProfile ? el('button', { class: 'link', type: 'button', onclick: onProfile }, 'Profile') : null)));
}

/** The Sortify points balance, next to the streak on Home (SPEC.md 17.2). */
export function showPoints(root, balance) {
  const pill = root.querySelector('.points-pill');
  if (!pill) return;
  pill.querySelector('.points-text').textContent = balanceText(balance);
  pill.hidden = typeof balance !== 'number';
}

/** Fill in the daily streak on Home, if it is still showing. */
export function showStreakLine(root, streak) {
  const pill = root.querySelector('.streak-pill');
  if (!pill) return;
  const n = streak?.current ?? 0;
  pill.querySelector('.streak-text').textContent = `${n} ${n === 1 ? 'day' : 'days'}`;
  pill.hidden = n === 0;
}





// ---- Tutorial introduction ----

export function renderTutorial(root, { tutorial, onStart, onSkip, onBack }) {
  mount(root, el('div', { class: 'screen menu tutorial-screen' },

    band({ title: `${tutorial.band}: how to play`, back: { label: 'Back to home', onClick: onBack } }),

    el('div', { class: 'tutorial-content' },

      el('p', { class: 'hero-sub tutorial-description' }, tutorial.description),

      el('section', { class: 'tutorial-panel' },
        el('p', { class: 'tutorial-kicker' }, 'THE RULES'),
        el('h2', {}, 'How it works'),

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
        el('p', { class: 'tutorial-kicker' }, 'YOUR FIRST TRY'),
        el('h2', {}, 'Let’s practise!'),
        el('p', {}, tutorial.exampleIntro),
        el('p', { class: 'tutorial-example-note' },
          'You will complete one example using the actual game controls.'
        )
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
        }, 'Skip tutorial')
      )
    )
  ));
}


// ---- Tutorial completion ----

export function renderTutorialComplete(root, {
  tutorial,
  onContinue,
  onReplay,
  onHome
}) {
  mount(root, el('div', { class: 'screen menu tutorial-screen' },

    el('header', { class: 'hero' },
      el('p', { class: 'card-kicker' }, tutorial.name),
      el('h1', {
        class: 'hero-title',
        tabindex: '-1',
        'data-autofocus': true
      }, 'Tutorial complete!'),

      el('p', { class: 'hero-sub' },
        'Great work! You have completed the example and learned the basics.'
      )
    ),

    el('div', { class: 'actions tutorial-actions' },

      el('button', {
        class: 'btn btn-primary',
        type: 'button',
        onclick: onContinue
      }, 'Choose a level'),

      el('button', {
        class: 'btn',
        type: 'button',
        onclick: onReplay
      }, 'Replay tutorial'),

      el('button', {
        class: 'btn btn-ghost',
        type: 'button',
        onclick: onHome
      }, 'Home')
    )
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
  const pills = starsMax === null ? [] : [el('span', { class: 'pill' }, `${starsEarned} of ${starsMax} `, starsEl(1, 14))];
  mount(root, el('div', { class: 'screen menu' },
    band({ title: title ?? modeName, tag, back: { label: 'Back to home', onClick: onBack }, pills }),

    el('div', { class: 'actions tutorial-level-actions' },
      el('button', {
        class: 'btn btn-ghost',
        type: 'button',
        onclick: onTutorial
      }, 'How to play')
    ),

    el('ul', { class: 'card-list', role: 'list' }, levels.map((l) => {
      const open = l.count > 0;

      return el('li', {},
        el('button', {
          class: `card${l.recommended ? ' is-recommended' : ''}`,
          type: 'button',
          disabled: !open,
          onclick: open ? () => onPick(l.level) : null,
        },

        el('span', { class: 'card-kicker' },
          `${unit} ${l.level}`,
          l.recommended ? el('span', { class: 'recommended-badge' }, 'Recommended') : null
        ),

        el('span', { class: 'card-title' }, l.name),

        el('span', { class: 'card-sub' },
          `${l.count} items`, l.best == null ? '' : ` · Best ${percent(l.best)}`),

        el('span', { class: 'card-stars' }, starsEl(l.stars, 18)),

        l.tip ? el('span', { class: 'card-tip' }, l.tip) : null
        )
      );
    }))
  ));
}


// A level's summary (SPEC.md 14.5, 17.5): the same lines as Today's sort (score, points, rank),
// then one primary button for the next recommended level, and small links for the rest.
export function renderSummary(root, {
  summary,
  title,
  binLabel,
  stars = null,
  next = null,
  onPractice,
  onReplay,
  onLevels,
  onReview = null
}) {
  const { correct, total, accuracy, score, missed, practice } = summary;
  const primary = next ?? { label: 'All levels', onClick: onLevels };

  mount(root, el('div', { class: 'screen menu' },
    band({ title, tag: practice ? 'Practice, not counted' : null, back: { label: 'Back to levels', onClick: onLevels } }),

    el('section', { class: 'sum' },
      stars === null ? null : el('div', { class: 'summary-stars' }, starsEl(stars, 40)),
      el('h1', { class: 'sum-heading', tabindex: '-1', 'data-autofocus': true }, summaryHeading(accuracy)),
      el('p', { class: 'sum-meta' }, `You sorted ${correct} of ${total} right (${percent(accuracy)}).`),
      // Score first; the server's lines (points, rank) follow when it has answered (showDailyLines).
      el('div', { class: 'daily-lines', role: 'status' }, el('p', { class: 'daily-line' }, `Score ${score}`))
    ),

    missed.length
      ? el('section', { class: 'missed' },
          el('h2', {}, 'Worth another look'),

          el('ul', { role: 'list' }, missed.map((it) =>
            el('li', { class: 'missed-item' },
              el('strong', {}, it.name),
              el('span', { class: 'missed-bin' }, ` → ${binLabel(it.bin)}`),
              el('p', {}, it.reason)
            )
          ))
        )
      : el('p', { class: 'all-right' }, 'Every item in the right bin. Nice!'),

    el('div', { class: 'actions' },
      el('button', { class: 'btn btn-primary', type: 'button', onclick: primary.onClick }, primary.label),

      missed.length
        ? el('button', { class: 'btn', type: 'button', onclick: onPractice }, 'Practice missed items')
        : null,

      missed.length && onReview
        ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: onReview }, 'See them in the sorting book')
        : null,

      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onReplay }, 'Play again'),

      next ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: onLevels }, 'All levels') : null)));
}


// Today's sort summary (SPEC.md 17.1): the lines fill in from the server (showDailyLines);
// Home is the main button, "Replay today's items" a small link.
export function renderDailySummary(root, { summary, binLabel, onHome, onReplay, onReview = null }) {
  const { correct, total, accuracy, score, missed } = summary;

  mount(root, el('div', { class: 'screen menu' },
    band({ title: "Today's sort", back: { label: 'Back to home', onClick: onHome } }),
    el('section', { class: 'sum' },
      el('h1', { class: 'sum-heading', tabindex: '-1', 'data-autofocus': true }, summaryHeading(accuracy)),
      el('p', { class: 'sum-meta' }, `You sorted ${correct} of ${total} right (${percent(accuracy)}).`),
      // Score first; the other lines follow when the server has answered.
      el('div', { class: 'daily-lines', role: 'status' }, el('p', { class: 'daily-line' }, `Score ${score}`))),

    missed.length
      ? el('section', { class: 'missed' },
          el('h2', {}, 'Worth another look'),
          el('ul', { role: 'list' }, missed.map((it) =>
            el('li', { class: 'missed-item' },
              el('strong', {}, it.name),
              el('span', { class: 'missed-bin' }, ` → ${binLabel(it.bin)}`),
              el('p', {}, it.reason)))))
      : el('p', { class: 'all-right' }, 'Every item in the right bin. Nice!'),

    el('div', { class: 'actions' },
      el('button', { class: 'btn btn-primary', type: 'button', onclick: onHome }, 'Home'),
      missed.length && onReview
        ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: onReview }, reviewLabel(missed.length))
        : null,
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onReplay }, "Replay today's items"))));
}

/** The lines under Today's sort's summary: strings, one line each. */
// A line is text, or { text, onClick } for a line that links somewhere (the nickname note to Profile).
export function showDailyLines(root, lines) {
  const box = root.querySelector('.daily-lines');
  if (!box) return;
  box.replaceChildren(...lines.map((line) => (typeof line === 'string' ? dailyLine(line)
    : el('p', { class: 'daily-line' }, el('button', { class: 'btn-link', type: 'button', onclick: line.onClick }, line.text)))));
}

// A "+N Sortify points" line gets the coin (SPEC 16.3: points use the sparkle, in gold).
function dailyLine(text) {
  if (/^\+\d+ Sortify points?/.test(text)) {
    return el('p', { class: 'daily-line line-pts' }, el('span', { class: 'coin-mini', html: pointsCoinSvg(26) }), el('span', {}, text));
  }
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
      }, 'Try again')
    )
  ));
}