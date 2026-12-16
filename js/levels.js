// The levels of each step (SPEC.md 7.1, 7.2). No DOM. The game and the API
// both use it, so they always agree on what a level holds.
//   Quick Sort (Which Bin?): the levels in items.json (`levels`, item.level).
//   Prep & Sort (Bin Day): its own levels (`binDayLevels`, item.binDayLevel), by the steps (0.5.0).
//   Learn the Rules (ask-questions): the same levels as Which Bin? (7.2). A run plays one item from each group of
//   the level, a group being the items that take the same answers (same exitNode).
import { shuffled } from './round.js';

/** [{ level, name, items }] for a mode, in play order. */
export function levelsFor(data, mode) {
  if (mode === 'prep-sort') {
    return (data.binDayLevels ?? []).map((l) => ({
      level: l.level,
      name: l.name,
      items: data.items.filter((it) => it.binDayLevel === l.level),
    }));
  }
  return (data.levels ?? []).map((l) => ({
    level: l.level,
    name: l.name,
    items: data.items.filter((it) => it.level === l.level),
  }));
}

/** The items of one level of a mode, or [] if there is no such level. */
export function levelItemsFor(data, mode, level) {
  return levelsFor(data, mode).find((l) => l.level === level)?.items ?? [];
}

/**
 * Learn the Rules (SPEC.md 7.2): a level's items grouped by the answers they take (their exitNode), in data order.
 * [[item, ...], ...]
 */
export function learnGroups(items) {
  const groups = new Map();
  for (const it of items) {
    if (!groups.has(it.exitNode)) groups.set(it.exitNode, []);
    groups.get(it.exitNode).push(it);
  }
  return [...groups.values()];
}

/** One Learn the Rules run: one item picked from each group, in a shuffled order. */
export function learnRunItems(items, rng = Math.random) {
  return shuffled(learnGroups(items).map((g) => g[Math.floor(rng() * g.length)]), rng);
}

/** The data layout a version belongs to: "major.minor" (SPEC.md 7.3, 14.7). */
export function layoutOf(version) {
  return String(version ?? '').split('.').slice(0, 2).join('.');
}
