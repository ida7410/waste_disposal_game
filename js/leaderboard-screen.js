// The general leaderboards (SPEC.md 14.7): score (this week or all time) and streaks.
// List / Index pattern (.ux-profile.md): two segmented controls, one tile of rows, a skeleton
// while loading, and a real empty state. Nicknames are player text: textContent only.
import { el, mount } from './dom.js';
import { band } from './band.js';

/**
 * state: { status: 'loading' | 'ready' | 'disabled' | 'error', entries?, me? }.
 * board: 'score' | 'streaks'; period: 'week' | 'all' (score only).
 * onAddNickname: opens the profile, where a nickname is added.
 */
// A choice that the keyboard moved to: its button gets focus again after the screen is redrawn.
let refocus = null;
// The board is drawn again (loading, then the result): a choice keeps its focus for a few seconds, then it lapses.
const FOCUS_MS = 3000;

export function renderLeaderboard(root, { board, period, state, onBoard, onPeriod, onBack, onAddNickname = null }) {
  mount(root, el('div', { class: 'screen menu leaderboard' },
    band({ title: 'Leaderboards', back: { label: 'Back to Home', onClick: onBack } }),
    segmented('Board', [['Score', 'score'], ['Streaks', 'streaks']], board, onBoard),
    board === 'score' ? segmented('Period', [['This week', 'week'], ['All time', 'all']], period, onPeriod) : null,
    body(state, { board, period, onRetry: onPeriod, onAddNickname })));
  if (refocus && Date.now() - refocus.at < FOCUS_MS) {
    root.querySelector(`[data-seg="${refocus.label}"][data-value="${refocus.value}"]`)?.focus({ preventScroll: true });
  }
}

// A radio group (WAI-ARIA): one Tab stop (the chosen option), arrow keys move and choose, Home and End jump.
function segmented(label, options, current, onPick) {
  const pick = (value) => { refocus = { label, value, at: Date.now() }; onPick(value); };
  const onKey = (e, index) => {
    const last = options.length - 1;
    const next = { ArrowRight: index + 1, ArrowDown: index + 1, ArrowLeft: index - 1, ArrowUp: index - 1, Home: 0, End: last }[e.key];
    if (next === undefined) return;
    e.preventDefault();
    pick(options[(next + options.length) % options.length][1]);
  };
  return el('div', { class: 'segmented', role: 'radiogroup', 'aria-label': label },
    options.map(([text, value], index) => el('button', {
      class: 'seg-btn', type: 'button', role: 'radio', 'data-seg': label, 'data-value': value,
      'aria-checked': String(value === current), tabindex: value === current ? '0' : '-1',
      onclick: () => pick(value), onkeydown: (e) => onKey(e, index),
    }, text)));
}

function valueText(e, points) {
  if (points) return String(e.score);
  return `${e.current} ${e.current === 1 ? 'day' : 'days'} · best ${e.best}`;
}

function meText(me, points) {
  if (points) return `You’re #${me.rank} with a score of ${me.score}.`;
  return `You’re #${me.rank} with a ${me.current}-day streak.`;
}

function skeletonRows(n) {
  return Array.from({ length: n }, () => el('li', { class: 'lb-row is-skeleton', 'aria-hidden': 'true' },
    el('span', { class: 'skel-bar skel-sm' }), el('span', { class: 'skel-bar' }), el('span', { class: 'skel-bar skel-sm' })));
}

function body(state, { board, period, onRetry, onAddNickname }) {
  const points = board === 'score';
  if (state.status === 'loading') {
    return el('section', { class: 'tile lb-tile', role: 'status', 'aria-busy': 'true', 'aria-label': 'Loading the board' },
      el('ol', { class: 'lb-list' }, skeletonRows(5)));
  }
  if (state.status === 'disabled') return el('p', { class: 'card-sub', role: 'status' }, 'Leaderboards need the online service.');
  if (state.status === 'error') {
    return el('div', { class: 'actions' },
      el('p', { role: 'status' }, 'Couldn’t load the leaderboard. Check your connection and try again.'),
      el('button', { class: 'btn btn-primary', type: 'button', onclick: () => onRetry(period) }, 'Try Again'));
  }
  if (!state.entries.length) {
    // The empty state: what it is, what to do, and the button that does it.
    return el('section', { class: 'tile empty-state' },
      el('h2', {}, 'No one on the board yet.'),
      el('p', { class: 'card-sub' }, 'Add a nickname and play Today’s sort to be first.'),
      onAddNickname ? el('div', { class: 'actions' },
        el('button', { class: 'btn btn-primary', type: 'button', onclick: onAddNickname }, 'Add nickname')) : null);
  }
  // The player's own row is highlighted when they are on the list.
  const mine = state.me?.rank;
  const onList = state.entries.some((e) => e.rank === mine);
  return el('div', { class: 'leaderboard-body' },
    el('section', { class: 'tile lb-tile' },
      el('ol', { class: 'lb-list', 'aria-label': points ? 'Top players by points' : 'Top players by streak' },
        state.entries.map((e) => el('li', { class: `lb-row${e.rank === mine ? ' is-me' : ''}` },
          el('span', { class: 'lb-rank' }, String(e.rank)),
          el('span', { class: 'lb-name' }, e.nickname, e.rank === mine ? el('span', { class: 'sr-only' }, ' (you)') : null),
          el('span', { class: 'lb-value' }, valueText(e, points)))))),
    state.me && !onList
      ? el('p', { class: 'leaderboard-me', role: 'status' }, meText(state.me, points))
      : null);
}
