// Menu screens: home, tutorial, level picker, end-of-level summary, load error.
import { el, mount } from './dom.js';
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
export function renderHome(root, { steps, onOpen, onPlay, onProfile = null, onLeaderboard = null, onBook = null, startHere = false, lead = null }) {
  mount(root, el('div', { class: 'screen menu' },
    el('header', { class: 'hero' },
      el('h1', { class: 'hero-title', tabindex: '-1', 'data-autofocus': true }, 'SortRight'),
      el('p', { class: 'hero-sub' }, 'Practise sorting household waste the Toronto way.'),
      // Plain text for now (SPEC.md 14: design comes later).
      el('p', { class: 'streak-line', hidden: true }),
      // The points balance and the book entry share a row, so the book is visible without scrolling.
      el('div', { class: 'hero-row' },
        el('p', { class: 'points-pill', hidden: true }),
        onBook ? el('button', { class: 'btn btn-small', type: 'button', onclick: onBook }, 'Sorting book') : null)),
    lead ? el('section', { class: 'lead-card', 'aria-label': 'Next up' },
      el('p', { class: 'lead-text' }, lead.title),
      el('p', { class: 'lead-sub' }, lead.subtitle),
      lead.detail ? el('p', { class: 'lead-sub' }, lead.detail) : null,
      el('div', { class: 'actions' },
        lead.primary
          ? el('button', { class: 'btn btn-primary', type: 'button', onclick: lead.primary.onClick }, lead.primary.label)
          : null,
        lead.secondary
          ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: lead.secondary.onClick }, lead.secondary.label)
          : null,
        lead.link
          ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: lead.link.onClick }, lead.link.label)
          : null)) : null,
    el('ul', { class: 'card-list step-list', role: 'list' }, steps.map((s) => el('li', { class: 'step-card' },
      // The card's own tap target opens the step's level list (SPEC.md 16.4, 17.5).
      el('button', {
        class: 'card step-main', type: 'button', disabled: !s.ready,
        onclick: s.ready ? () => onOpen(s.id) : null,
      },
      startHere && s.id === 'ask-questions' ? el('span', { class: 'card-kicker' }, 'Start here') : null,
      el('span', { class: 'card-title' }, s.name),
      el('span', { class: 'card-sub' }, s.ready ? s.blurb : `${s.blurb} Coming soon.`)),
      // The recommendation, with its own Play button (a button inside a button is not allowed).
      s.next
        ? el('div', { class: 'step-next' },
          el('span', { class: 'step-next-text' }, s.next.text),
          starsEl(s.next.stars, 18),
          el('span', { class: 'step-count' }, s.next.cleared),
          el('button', {
            class: 'btn btn-small btn-primary', type: 'button',
            'aria-label': `Play ${s.next.label}`,
            onclick: () => onPlay(s.id, s.next.level),
          }, 'Play'))
        : s.allCleared
          ? el('div', { class: 'step-next' }, el('span', { class: 'step-next-text' }, s.allClearedText))
          : null))),
    el('div', { class: 'actions' },
      onLeaderboard ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: onLeaderboard }, 'Leaderboards') : null,
      onProfile ? el('button', { class: 'btn btn-ghost', type: 'button', onclick: onProfile }, 'Your profile') : null)));
}

/** The Sortify points balance, next to the streak on Home (SPEC.md 17.2). */
export function showPoints(root, balance) {
  const pill = root.querySelector('.points-pill');
  if (!pill) return;
  pill.textContent = balanceText(balance);
  pill.hidden = typeof balance !== 'number';
}

/** Fill in the daily streak on Home, if it is still showing. */
export function showStreakLine(root, text) {
  const line = root.querySelector('.streak-line');
  if (line) {
    line.textContent = text;
    line.hidden = !text;
  }
}





// ---- Tutorial introduction ----

export function renderTutorial(root, { tutorial, onStart, onSkip, onBack }) {
  mount(root, el('div', { class: 'screen menu tutorial-screen' },

    el('header', { class: 'topbar' },
      el('button', {
        class: 'btn btn-ghost',
        type: 'button',
        onclick: onBack
      }, '‹ Home'),

      el('h1', {
        class: 'topbar-title',
        tabindex: '-1',
        'data-autofocus': true
      }, `${tutorial.name}: How to play`)
    ),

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
  unit = 'Level',
  levels,
  onPick,
  onBack,
  onTutorial
}) {
  mount(root, el('div', { class: 'screen menu' },

    el('header', { class: 'topbar' },
      el('button', {
        class: 'btn btn-ghost',
        type: 'button',
        onclick: onBack
      }, '‹ Home'),

      el('h1', {
        class: 'topbar-title',
        tabindex: '-1',
        'data-autofocus': true
      }, `${modeName}: choose a level`)
    ),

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

    el('header', { class: 'hero' },
      el('p', { class: 'card-kicker' }, practice ? `${title}: practice` : title),

      el('h1', {
        class: 'hero-title',
        tabindex: '-1',
        'data-autofocus': true
      }, summaryHeading(accuracy)),

      el('p', { class: 'hero-sub' },
        `You sorted ${correct} of ${total} right (${percent(accuracy)}).`
      ),

      stars === null ? null : el('div', { class: 'summary-stars' }, starsEl(stars, 32)),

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
    el('header', { class: 'hero' },
      el('p', { class: 'card-kicker' }, "Today's sort"),
      el('h1', { class: 'hero-title', tabindex: '-1', 'data-autofocus': true }, summaryHeading(accuracy)),
      el('p', { class: 'hero-sub' }, `You sorted ${correct} of ${total} right (${percent(accuracy)}).`),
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
  box.replaceChildren(...lines.map((line) => (typeof line === 'string'
    ? el('p', { class: 'daily-line' }, line)
    : el('p', { class: 'daily-line' }, el('button', { class: 'btn-link', type: 'button', onclick: line.onClick }, line.text)))));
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