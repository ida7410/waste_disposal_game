// The game data the server scores against: the bundled data/items.json,
// checked with the same rules as the game (validate-core.js). Loaded once per
// function instance. vercel.json ships data/** and js/** with the functions.
import { readFileSync } from 'node:fs';
import { validateData } from '../../js/validate-core.js';
import { createFlow, nodeById } from '../../js/flow.js';
import { levelsFor, layoutOf } from '../../js/levels.js';

const raw = JSON.parse(readFileSync(new URL('../../data/items.json', import.meta.url), 'utf8'));
const { validItems } = validateData(raw);

export const DATA_VERSION = raw.version;
export const MODES = ['quick-sort', 'prep-sort', 'ask-questions'];
/** Runs and bests count for leaderboards only within this layout (SPEC.md 14.7). */
export const LAYOUT = layoutOf(DATA_VERSION);

const data = { ...raw, items: validItems };

export const gameData = {
  version: raw.version,
  bins: raw.bins,
  items: validItems,
  itemById: new Map(validItems.map((it) => [it.id, it])),
  flow: createFlow(data),
  // Each step's levels (Learn the Rules: chapters), as the game shows them (js/levels.js).
  levelsByMode: Object.fromEntries(MODES.map((m) => [m, levelsFor(data, m)])),
};

/** The level numbers a mode plays: e.g. 1-4 (Which Bin?) or 1-4 chapters (Learn the Rules). */
export function levelNumbers(mode) {
  return gameData.levelsByMode[mode].map((l) => l.level);
}

/** The items of one level of a mode, in data order. */
export function levelItems(mode, level) {
  return gameData.levelsByMode[mode].find((l) => l.level === level)?.items ?? [];
}

/** The bin a "Can't empty it now" item goes to (the prep node's partial leaf), or null. */
export function cantEmptyBin() {
  const leaf = nodeById(gameData.flow, gameData.flow.prepNode?.cantEmptyTo);
  return leaf?.bin ?? null;
}
