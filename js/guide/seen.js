// Whether a player has seen a mode's tutorial (SPEC.md 15.4): set by Skip and by
// finishing it. Stored under one sortright.* key; storage may be blocked (try/catch).
export const SEEN_KEY = 'sortright.tutorials.v1';

export function markTutorialSeen(mode, store = globalThis.localStorage) {
  try {
    const seen = readSeen(store);
    seen[mode] = true;
    store.setItem(SEEN_KEY, JSON.stringify(seen));
  } catch {
    // Storage blocked: the tutorial just isn't remembered.
  }
}

export function tutorialSeen(mode, store = globalThis.localStorage) {
  return Boolean(readSeen(store)[mode]);
}

function readSeen(store) {
  try {
    const parsed = JSON.parse(store?.getItem(SEEN_KEY) ?? 'null');
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

/** Where a step opens (SPEC 15.4): its tutorial the first time, then straight to its levels. */
export function stepOpensTo(mode, store = globalThis.localStorage) {
  return tutorialSeen(mode, store) ? 'levels' : 'tutorial';
}
