// The run in progress, saved after every answer (SPEC.md 17.4). No DOM.
// Only full level runs and Today's sort are saved (not practice or tutorials). One run at a time.
// Today's sort is only resumable on its own Toronto day (SPEC.md 17.4).
// Every storage call is wrapped: a blocked or full store never stops an answer.
import { layoutOf } from './levels.js';
import { torontoDay } from './streak.js';

export const RUN_KEY = 'sortright.run.v1';
export const RUN_EXPIRES_MS = 24 * 60 * 60 * 1000;

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** Save the run as it stands after an answer. `run`: { mode, level, dataVersion, itemIds, results, startedAt }. */
export function saveRun(run, { now = new Date(), store = defaultStore() } = {}) {
  try {
    store?.setItem(RUN_KEY, JSON.stringify({ ...run, layout: layoutOf(run.dataVersion), savedAt: now.toISOString() }));
    return true;
  } catch {
    return false;
  }
}

/** The saved run, or null. Expired runs and runs from another data layout are dropped. */
export function loadRun({ now = new Date(), layout, store = defaultStore() } = {}) {
  let run;
  try {
    run = JSON.parse(store?.getItem(RUN_KEY) ?? 'null');
  } catch {
    run = null;
  }
  if (!run || typeof run !== 'object' || !Array.isArray(run.itemIds) || !Array.isArray(run.results)) {
    if (run) clearRun(store);
    return null;
  }
  const fresh = now.getTime() - new Date(run.savedAt).getTime() < RUN_EXPIRES_MS;
  const stillToday = run.mode !== 'daily' || run.day === torontoDay(now);
  if (!fresh || !stillToday || run.layout !== layout) {
    clearRun(store);
    return null;
  }
  return run;
}

export function clearRun(store = defaultStore()) {
  try {
    store?.removeItem(RUN_KEY);
  } catch {
    // Storage blocked: nothing saved here.
  }
}
