// The sorting book's mark rules (SPEC.md 17.7). No DOM, no network.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { emptyBook, recordAnswer, mergeBooks, rebuildFromRuns, itemView, masteredCount, recordBookAnswer, loadBook, saveBook, clearBook, BOOK_KEY } from '../js/book.js';
import { clearLocalData } from '../js/privacy.js';

const data = JSON.parse(readFileSync(new URL('../data/items.json', import.meta.url), 'utf8'));
const T = (iso) => new Date(iso).getTime();
const D = { mon: '2026-12-07', tue: '2026-12-08', wed: '2026-12-09', thu: '2026-12-10', fri: '2026-12-11' };

test('a right answer on a new Toronto day adds a mark; a second answer that day adds nothing', () => {
  let b = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: T('2026-12-07T15:00Z'), day: D.mon });
  b = recordAnswer(b, { itemId: 'can', correct: true, at: T('2026-12-07T20:00Z'), day: D.mon });
  assert.equal(itemView(b, 'can').marks, 1);
  b = recordAnswer(b, { itemId: 'can', correct: true, at: T('2026-12-08T15:00Z'), day: D.tue });
  assert.equal(itemView(b, 'can').marks, 2);
});

test('three marks is mastered, and the book never shows more than three', () => {
  let b = emptyBook();
  for (const day of [D.mon, D.tue, D.wed, D.thu]) b = recordAnswer(b, { itemId: 'can', correct: true, at: T(`${day}T15:00Z`), day });
  const v = itemView(b, 'can');
  assert.equal(v.marks, 3);
  assert.equal(v.mastered, true);
  assert.equal(itemView(recordAnswer(emptyBook(), { itemId: 'x', correct: true, at: 1, day: D.mon }), 'x').mastered, false);
});

test('a wrong answer never removes a mark, and shows "Try again" until the next right answer', () => {
  let b = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: T('2026-12-07T15:00Z'), day: D.mon });
  b = recordAnswer(b, { itemId: 'can', correct: false, at: T('2026-12-08T15:00Z'), day: D.tue });
  assert.equal(itemView(b, 'can').marks, 1, 'the mark stays');
  assert.equal(itemView(b, 'can').tryAgain, true);
  b = recordAnswer(b, { itemId: 'can', correct: true, at: T('2026-12-09T15:00Z'), day: D.wed });
  assert.equal(itemView(b, 'can').marks, 2);
  assert.equal(itemView(b, 'can').tryAgain, false);
});

test('the latest answer by time decides "Try again", even when answers arrive out of order', () => {
  let b = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: T('2026-12-09T15:00Z'), day: D.wed });
  b = recordAnswer(b, { itemId: 'can', correct: false, at: T('2026-12-08T15:00Z'), day: D.tue }); // older answer, arrives later
  assert.equal(itemView(b, 'can').tryAgain, false, 'the newer right answer is still the latest');
});

test('merging two copies is a union of days, and keeps the newer latest answer; it is idempotent', () => {
  const phone = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: T('2026-12-07T15:00Z'), day: D.mon });
  const laptop = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: T('2026-12-08T15:00Z'), day: D.tue });
  const phoneWrong = recordAnswer(phone, { itemId: 'can', correct: false, at: T('2026-12-09T15:00Z'), day: D.wed });
  const merged = mergeBooks(phone, laptop);
  assert.equal(itemView(merged, 'can').marks, 2, 'a mark from each device, no double count');
  assert.deepEqual(mergeBooks(merged, merged), merged, 'merging again changes nothing');
  assert.deepEqual(mergeBooks(laptop, phone), merged, 'order does not matter');
  assert.equal(itemView(mergeBooks(laptop, phoneWrong), 'can').tryAgain, true, 'the newer wrong answer wins across devices');
});

test('rebuilding from scored results gives the same book as the device for the same answers', () => {
  const answers = [
    { day: D.mon, at: T('2026-12-07T15:00Z'), items: [{ itemId: 'can', correct: true }, { itemId: 'pizza', correct: false }] },
    { day: D.tue, at: T('2026-12-08T15:00Z'), items: [{ itemId: 'can', correct: true }, { itemId: 'pizza', correct: true }] },
    { day: D.tue, at: T('2026-12-08T16:00Z'), items: [{ itemId: 'can', correct: false }] },
  ];
  let device = emptyBook();
  for (const run of answers) {
    for (const it of run.items) device = recordAnswer(device, { itemId: it.itemId, correct: it.correct, at: run.at, day: run.day });
  }
  const rebuilt = rebuildFromRuns(answers.map((r) => ({ day: r.day, createdAt: r.at, items: r.items })));
  assert.deepEqual(rebuilt, device);
});

test('tutorials never count', () => {
  const b = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: 1, day: D.mon });
  assert.deepEqual(recordBookAnswer(b, { itemId: 'can', correct: true }, { at: 2, day: D.tue, tutorial: true }), b);
  assert.notDeepEqual(recordBookAnswer(b, { itemId: 'can', correct: true }, { at: 2, day: D.tue }), b, 'a real answer counts');
});

test('a new item in the data is hidden until it is answered; the count is of mastered items only', () => {
  const items = data.items;
  const b = recordAnswer(emptyBook(), { itemId: items[0].id, correct: true, at: 1, day: D.mon });
  assert.equal(itemView(b, 'brand-new-item').seen, false);
  assert.equal(itemView(b, items[0].id).seen, true);
  assert.equal(masteredCount(b, items), 0);
  const all = items.reduce((book, it) => {
    let x = book;
    for (const day of [D.mon, D.tue, D.wed]) x = recordAnswer(x, { itemId: it.id, correct: true, at: 1, day });
    return x;
  }, emptyBook());
  assert.equal(masteredCount(all, items), items.length, 'every item mastered: the whole game is complete');
});

test('the device copy: stored, read back, cleared, and cleared with "Delete my data"', () => {
  const store = new Map();
  // Like localStorage: length and key(i) too, since clearing lists the keys.
  const fake = {
    getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: (k) => store.delete(k),
    get length() { return store.size; }, key: (i) => [...store.keys()][i] ?? null,
  };
  const b = recordAnswer(emptyBook(), { itemId: 'can', correct: true, at: 1, day: D.mon });
  saveBook(b, fake);
  assert.deepEqual(loadBook(fake), b);
  store.set(BOOK_KEY, '{nope');
  assert.deepEqual(loadBook(fake), emptyBook(), 'damaged storage gives an empty book');
  saveBook(b, fake);
  clearLocalData(fake);
  assert.equal(store.has(BOOK_KEY), false, 'Delete my data clears the device book');
  const blocked = { getItem() { throw new Error('x'); }, setItem() { throw new Error('x'); }, removeItem() { throw new Error('x'); } };
  assert.equal(saveBook(b, blocked), false);
  assert.deepEqual(loadBook(blocked), emptyBook());
  assert.doesNotThrow(() => clearBook(blocked));
});
