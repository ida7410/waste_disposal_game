// The general leaderboards (SPEC.md 14.7): points (this week or all time) and streaks.
// Plain and functional for now (design comes later). Nicknames are player text:
// textContent only, never innerHTML.
import { el, mount } from './dom.js';

/**
 * state: { status: 'loading' | 'ready' | 'disabled' | 'error', board?, entries?, me? }.
 * board: 'points' | 'streaks'; period: 'week' | 'all' (points only).
 */
export function renderLeaderboard(root, { board, period, state, onBoard, onPeriod, onBack }) {
  const toggle = (label, value, current, onPick) => el('button', {
    class: 'btn', type: 'button', 'aria-pressed': String(value === current), onclick: () => onPick(value),
  }, label);

  mount(root, el('div', { class: 'screen menu leaderboard' },
    el('header', { class: 'topbar' },
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onBack }, '‹ Home'),
      el('h1', { class: 'topbar-title', tabindex: '-1', 'data-autofocus': true }, 'Leaderboards')),

    el('div', { class: 'toggle-row', role: 'group', 'aria-label': 'Board' },
      toggle('Points', 'points', board, onBoard),
      toggle('Streaks', 'streaks', board, onBoard)),

    board === 'points'
      ? el('div', { class: 'toggle-row', role: 'group', 'aria-label': 'Period' },
        toggle('This week', 'week', period, onPeriod),
        toggle('All time', 'all', period, onPeriod))
      : null,

    body(state, { board, period, onRetry: onPeriod })));
}

function meText(me, points) {
  if (points) return `You’re #${me.rank} with ${me.points} points.`;
  return `You’re #${me.rank} with a ${me.current}-day streak.`;
}

function scoreText(e, points) {
  if (points) return `${e.points} pts`;
  return `${e.current}-day streak · best ${e.best}`;
}

function body(state, { board, period, onRetry }) {
  if (state.status === 'loading') return el('p', { class: 'card-sub', role: 'status' }, 'Loading…');
  if (state.status === 'disabled') return el('p', { class: 'card-sub', role: 'status' }, 'Leaderboards need the online service.');
  if (state.status === 'error') {
    return el('div', { class: 'actions' },
      el('p', { role: 'status' }, 'Couldn’t load the leaderboard. Check your connection and try again.'),
      el('button', { class: 'btn btn-primary', type: 'button', onclick: () => onRetry(period) }, 'Try again'));
  }
  const points = board === 'points';
  const meLine = state.me ? el('p', { class: 'leaderboard-me', role: 'status' }, meText(state.me, points)) : null;
  if (!state.entries.length) {
    return el('div', {},
      el('p', { class: 'card-sub' }, 'No named players here yet. Add a nickname in Your profile to be listed.'),
      meLine);
  }
  return el('div', {},
    el('ol', { class: 'leaderboard-list', 'aria-label': points ? 'Top players by points' : 'Top players by streak' },
      state.entries.map((e) => el('li', {},
        el('span', { class: 'leaderboard-name' }, `${e.rank}. ${e.nickname}`),
        el('span', { class: 'leaderboard-score' }, scoreText(e, points))))),
    meLine);
}
