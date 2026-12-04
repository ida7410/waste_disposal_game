// The leaderboard for one step and level (SPEC.md 14.7). Plain and functional for now
// (design comes later). Nicknames are player text: textContent only, never innerHTML.
import { el, mount } from './dom.js';
import { percent } from './text.js';

/**
 * state: { status: 'loading' | 'ready' | 'disabled' | 'error', entries?, me? }.
 * levels: [{ level, name }] for this step; unit: "Level" or "Chapter".
 */
export function renderLeaderboard(root, {
  modeName, unit, levels, level, period, state, onLevel, onPeriod, onBack,
}) {
  const toggle = (label, value, current, onPick) => el('button', {
    class: 'btn', type: 'button', 'aria-pressed': String(value === current), onclick: () => onPick(value),
  }, label);

  mount(root, el('div', { class: 'screen menu leaderboard' },
    el('header', { class: 'topbar' },
      el('button', { class: 'btn btn-ghost', type: 'button', onclick: onBack }, '‹ Levels'),
      el('h1', { class: 'topbar-title', tabindex: '-1', 'data-autofocus': true }, `${modeName}: leaderboard`)),

    el('div', { class: 'toggle-row', role: 'group', 'aria-label': 'Level' },
      levels.map((l) => toggle(`${unit} ${l.level}: ${l.name}`, l.level, level, onLevel))),

    el('div', { class: 'toggle-row', role: 'group', 'aria-label': 'Period' },
      toggle('This week', 'week', period, onPeriod),
      toggle('All time', 'all', period, onPeriod)),

    body(state, onPeriod, period)));
}

function body(state, onRetry, period) {
  if (state.status === 'loading') return el('p', { class: 'card-sub', role: 'status' }, 'Loading…');
  if (state.status === 'disabled') return el('p', { class: 'card-sub', role: 'status' }, 'Leaderboards need the online service.');
  if (state.status === 'error') {
    return el('div', { class: 'actions' },
      el('p', { role: 'status' }, 'Couldn’t load the leaderboard. Check your connection and try again.'),
      el('button', { class: 'btn btn-primary', type: 'button', onclick: () => onRetry(period) }, 'Try again'));
  }
  const me = state.me
    ? el('p', { class: 'leaderboard-me', role: 'status' }, `You’re #${state.me.rank} with ${state.me.score} points.`)
    : null;
  if (!state.entries.length) {
    return el('div', {},
      el('p', { class: 'card-sub' }, 'No named players here yet. Add a nickname in Your profile to be listed.'),
      me);
  }
  return el('div', {},
    el('ol', { class: 'leaderboard-list', 'aria-label': 'Top players' }, state.entries.map((e) => el('li', {},
      el('span', { class: 'leaderboard-name' }, `${e.rank}. ${e.nickname}`),
      el('span', { class: 'leaderboard-score' }, `${e.score} pts · ${percent(e.accuracy)}`)))),
    me);
}
