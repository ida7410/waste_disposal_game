// The game data the server scores against: the bundled data/items.json,
// checked with the same rules as the game (validate-core.js). Loaded once per
// function instance. vercel.json ships data/** and js/** with the functions.
import { readFileSync } from 'node:fs';
import { validateData } from '../../js/validate-core.js';
import { createFlow, nodeById } from '../../js/flow.js';

const raw = JSON.parse(readFileSync(new URL('../../data/items.json', import.meta.url), 'utf8'));
const { validItems } = validateData(raw);

export const DATA_VERSION = raw.version;
export const MODES = ['quick-sort', 'prep-sort', 'ask-questions'];

export const gameData = {
  version: raw.version,
  bins: raw.bins,
  levels: raw.levels.map((l) => l.level),
  items: validItems,
  itemById: new Map(validItems.map((it) => [it.id, it])),
  flow: createFlow({ ...raw, items: validItems }),
};

/** The items of a level, in data order. */
export function levelItems(level) {
  return gameData.items.filter((it) => it.level === level);
}

/** The bin a "Can't empty it now" item goes to (the prep node's partial leaf), or null. */
export function cantEmptyBin() {
  const leaf = nodeById(gameData.flow, gameData.flow.prepNode?.cantEmptyTo);
  return leaf?.bin ?? null;
}
