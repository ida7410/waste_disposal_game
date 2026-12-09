// Local progress: best accuracy per mode and level. No DOM.
// Every storage call is wrapped: the game must work when storage is blocked.
// Shape: { layout: '0.3', modes: { 'quick-sort': { 1: { best: 0.9 } } } }
// The layout is the data's major.minor version (SPEC.md 7.3): when it changes,
// old levels are gone, so saved progress is cleared once. Only this key is touched:
// the player, privacy OK and nickname stay.

const KEY = 'sortright.progress.v2';
let layout = null;

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Called once at boot with the data version. Clears progress saved for another layout. */
export function setProgressLayout(version, store = defaultStore()) {
  layout = String(version ?? '').split('.').slice(0, 2).join('.');
  try {
    const parsed = JSON.parse(store?.getItem(KEY) ?? 'null');
    if (parsed && parsed.layout !== layout) store?.removeItem(KEY);
  } catch {
    // Unreadable progress: it is ignored below and replaced on the next save.
  }
}

export function loadProgress(store = defaultStore()) {
  try {
    const raw = store?.getItem(KEY);
    const parsed = raw ? JSON.parse(raw) : {};
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return {};
    return layout === null || parsed.layout === layout ? parsed : {};
  } catch {
    return {};
  }
}

/** True once any level has been finished on this layout. Drives the "Start here" label. */
export function hasProgress(store = defaultStore()) {
  return Object.keys(loadProgress(store).modes ?? {}).length > 0;
}

export function bestAccuracy(mode, level, store = defaultStore()) {
  const best = loadProgress(store).modes?.[mode]?.[level]?.best;
  return typeof best === 'number' ? best : null;
}

export function recordLevel(mode, level, accuracy, store = defaultStore()) {
  try {
    const progress = loadProgress(store);
    const modes = progress.modes && typeof progress.modes === 'object' ? progress.modes : {};
    const levels = modes[mode] && typeof modes[mode] === 'object' ? modes[mode] : {};
    const prev = levels[level]?.best ?? 0;
    levels[level] = { best: Math.max(prev, accuracy) };
    modes[mode] = levels;
    store?.setItem(KEY, JSON.stringify({ ...progress, layout, modes }));
    return true;
  } catch {
    return false;
  }
}
