// Learn the Rules chapters (SPEC.md 7.2). No DOM and no imports, so the game
// and the API (game-data.js) share one set of rules. Callers pass the routes
// (buildRoutes in validate-core.js): map of node id -> [{ node, answer }].
//
// A chapter introduces some question nodes of the tree. An item belongs to the
// highest chapter that introduces a node on its route (from exitNode). Its
// walk stops, as correct, at the first question from a later chapter.

/** Map of question node id -> the chapter that introduces it. */
export function nodeChapters(chapters) {
  const map = new Map();
  for (const c of Array.isArray(chapters) ? chapters : []) {
    for (const id of Array.isArray(c?.introduces) ? c.introduces : []) map.set(id, c.chapter);
  }
  return map;
}

/** The chapter of an item: the highest one introducing a node on its route, or 0. */
export function itemChapter(item, routes, nodeChapter) {
  let best = 0;
  for (const step of routes.get(item.exitNode) ?? []) {
    best = Math.max(best, nodeChapter.get(step.node) ?? 0);
  }
  return best;
}

/** A chapter's items: its own items plus its alsoPlays, each once, in data order. */
export function chapterItems(data, chapter, routes) {
  const info = (data.chapters ?? []).find((c) => c.chapter === chapter);
  if (!info) return [];
  const nodeChapter = nodeChapters(data.chapters);
  const extra = new Set(Array.isArray(info.alsoPlays) ? info.alsoPlays : []);
  return data.items.filter((it) => extra.has(it.id) || itemChapter(it, routes, nodeChapter) === chapter);
}

/** True when a walk in `walkChapter` must stop before the question at `nodeId`. */
export function isLaterChapter(nodeChapter, walkChapter, nodeId) {
  if (walkChapter == null) return false;
  return (nodeChapter.get(nodeId) ?? 0) > walkChapter;
}
