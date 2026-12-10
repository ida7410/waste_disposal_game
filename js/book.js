// The sorting book (SPEC.md 17.7): marks per item, shared by the device and the server.
// No DOM. A book is { days: { itemId: ['2026-12-09', ...] }, last: { itemId: { at, correct } } }:
// the Toronto days an item was answered right on (a mark each, up to 3), and the latest
// answer by time. Both are merge-friendly, so the device copy and the server copy agree.

export const BOOK_KEY = 'sortright.book.v1';
export const MARKS_TO_MASTER = 3;

export const emptyBook = () => ({ days: {}, last: {} });

/**
 * Record one answer. A right answer on a new Toronto day adds a mark; a wrong answer
 * never removes one. `last` keeps the newer answer by time. Returns a new book.
 */
export function recordAnswer(book, { itemId, correct, at, day }) {
  const days = { ...book.days };
  const last = { ...book.last };
  if (correct && !(days[itemId] ?? []).includes(day)) {
    days[itemId] = [...(days[itemId] ?? []), day].sort();
  }
  const prev = last[itemId];
  if (!prev || at >= prev.at) last[itemId] = { at, correct: Boolean(correct) };
  return { days, last };
}

/** Two copies of the book, merged: days as a union, the newer latest answer per item. */
export function mergeBooks(a, b) {
  const days = { ...a.days };
  for (const [id, list] of Object.entries(b.days ?? {})) {
    days[id] = [...new Set([...(days[id] ?? []), ...list])].sort();
  }
  const last = { ...a.last };
  for (const [id, ans] of Object.entries(b.last ?? {})) {
    if (!last[id] || ans.at > last[id].at) last[id] = ans;
  }
  return { days, last };
}

/** Rebuild a book from scored runs: [{ day, createdAt (ms), items: [{ itemId, correct }] }]. */
export function rebuildFromRuns(runs) {
  let book = emptyBook();
  for (const run of runs) {
    for (const it of run.items ?? []) {
      book = recordAnswer(book, { itemId: it.itemId, correct: it.correct, at: run.createdAt, day: run.day });
    }
  }
  return book;
}

/** What the book shows for one item: seen, marks (0-3), mastered, and whether to say "Try again". */
export function itemView(book, itemId) {
  const days = book.days?.[itemId] ?? [];
  const last = book.last?.[itemId];
  const marks = Math.min(days.length, MARKS_TO_MASTER);
  return {
    seen: Boolean(last) || days.length > 0,
    marks,
    mastered: marks >= MARKS_TO_MASTER,
    tryAgain: Boolean(last) && !last.correct,
  };
}

/** How many of the items are mastered. */
export function masteredCount(book, items) {
  return items.filter((it) => itemView(book, it.id).mastered).length;
}

/**
 * Record an answer from a run. Tutorials never count: pass tutorial true and nothing is recorded.
 * `result` is a round result: { itemId, correct }.
 */
export function recordBookAnswer(book, result, { at, day, tutorial = false }) {
  if (tutorial || !result?.itemId) return book;
  return recordAnswer(book, { itemId: result.itemId, correct: result.correct, at, day });
}

// ---- The device copy ----

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** The device's book. Damaged or blocked storage gives an empty book. */
export function loadBook(store = defaultStore()) {
  try {
    const b = JSON.parse(store?.getItem(BOOK_KEY) ?? 'null');
    return b && typeof b === 'object' && b.days && b.last ? b : emptyBook();
  } catch {
    return emptyBook();
  }
}

export function saveBook(book, store = defaultStore()) {
  try {
    store?.setItem(BOOK_KEY, JSON.stringify(book));
    return true;
  } catch {
    return false;
  }
}

export function clearBook(store = defaultStore()) {
  try {
    store?.removeItem(BOOK_KEY);
  } catch {
    // Storage blocked: nothing saved here.
  }
}
