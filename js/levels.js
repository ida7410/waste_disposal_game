// The levels of each step (SPEC.md 7.1, 7.2). No DOM. The game and the API
// both use it, so they always agree on what a level holds.
//   Quick Sort (Which Bin?): the levels in items.json (`levels`, item.level).
//   Prep & Sort (Bin Day): its own levels (`binDayLevels`, item.binDayLevel), by the steps (0.5.0).
//   Learn the Rules (ask-questions): the chapters in items.json (`chapters`).
import { buildRoutes } from './validate-core.js';
import { chapterItems, itemChapter, nodeChapters } from './chapters.js';

/** [{ level, name, items }] for a mode, in play order. */
export function levelsFor(data, mode) {
  if (mode === 'ask-questions') {
    const routes = buildRoutes(data);
    return (data.chapters ?? []).map((c) => ({
      level: c.chapter,
      name: c.name,
      items: chapterItems(data, c.chapter, routes),
    }));
  }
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

/** The data layout a version belongs to: "major.minor" (SPEC.md 7.3, 14.7). */
export function layoutOf(version) {
  return String(version ?? '').split('.').slice(0, 2).join('.');
}

/** The chapter (Learn the Rules) an item is played in, or 0. */
export function chapterOfItem(data, item) {
  return itemChapter(item, buildRoutes(data), nodeChapters(data.chapters));
}
