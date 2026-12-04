// Validator rules for chapters[] (SPEC.md 8, 7.2). No DOM. Called from
// validate-core.js with the already-checked flow, so it adds only chapter rules.
import { nodeChapters, itemChapter } from './chapters.js';

/**
 * opts: { nodes: Map id -> node (checked flow), routes, edgesOf(node) -> [{ to }], items (objects only) }.
 * Pushes into `errors`.
 */
export function checkChapters(data, { nodes, routes, edgesOf, items }, errors) {
  const chapters = data.chapters;
  const byId = new Map(items.map((it) => [it.id, it]));

  chapters.forEach((c, i) => {
    if (c?.chapter !== i + 1) errors.push(`Chapter ${JSON.stringify(c?.chapter)} must be numbered ${i + 1} (in order).`);
    if (typeof c?.name !== 'string' || !c.name.trim()) errors.push(`Chapter ${i + 1} needs a name.`);
  });

  // Every question node is introduced by exactly one chapter, and only question nodes are.
  const introducedBy = new Map();
  for (const c of chapters) {
    for (const id of Array.isArray(c?.introduces) ? c.introduces : []) {
      const node = nodes.get(id);
      if (!node || node.type === 'leaf') {
        errors.push(`Chapter ${c?.chapter} introduces "${id}", which is not a question node.`);
        continue;
      }
      if (introducedBy.has(id)) errors.push(`Question "${id}" is introduced by chapters ${introducedBy.get(id)} and ${c.chapter}.`);
      else introducedBy.set(id, c.chapter);
    }
  }
  for (const n of nodes.values()) {
    if (n.type !== 'leaf' && !introducedBy.has(n.id)) errors.push(`Question "${n.id}" is not introduced by any chapter.`);
  }

  // A question's chapter is never earlier than the question before it.
  const chapterOf = nodeChapters(chapters);
  for (const n of nodes.values()) {
    if (n.type === 'leaf' || !chapterOf.has(n.id)) continue;
    for (const e of edgesOf(n)) {
      const child = nodes.get(e.to);
      if (!child || child.type === 'leaf' || !chapterOf.has(child.id)) continue;
      if (chapterOf.get(child.id) < chapterOf.get(n.id)) {
        errors.push(`Question "${n.id}" (chapter ${chapterOf.get(n.id)}) leads to "${child.id}" (chapter ${chapterOf.get(child.id)}), which comes earlier.`);
      }
    }
  }

  // alsoPlays: real items from a later chapter, each named at most once.
  const seenExtra = new Map();
  for (const c of chapters) {
    for (const id of Array.isArray(c?.alsoPlays) ? c.alsoPlays : []) {
      const it = byId.get(id);
      if (!it) { errors.push(`Chapter ${c?.chapter} alsoPlays "${id}", which is not an item.`); continue; }
      if (seenExtra.has(id)) errors.push(`Item "${id}" is in alsoPlays of chapters ${seenExtra.get(id)} and ${c.chapter}.`);
      else seenExtra.set(id, c.chapter);
      const own = itemChapter(it, routes, chapterOf);
      if (own <= c.chapter) errors.push(`Item "${id}" is in alsoPlays of chapter ${c.chapter}, but belongs to chapter ${own}; alsoPlays needs a later chapter.`);
    }
  }
}
