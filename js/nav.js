// Where Back goes (SPEC.md 16.4b): "up one level", not the history. Each screen has one fixed
// parent, so a finished tutorial, game or summary is never returned to by Back. No DOM.
// A screen is { kind, show, parent }: `show` draws it again, `parent` is the screen Back opens.

function screen(kind, show, parent = null) {
  return { kind, show, parent };
}

/** The screen Back opens, or null for Home (the root). */
export function backOf(s) {
  return s?.parent ?? null;
}

export const homeScreen = (show) => screen('home', show, null);

/** A step's level list: its parent is Home. */
export const levelsScreen = (show, home) => screen('levels', show, home);

/** How to Play and the example: the screen the tutorial was opened from (a level list or Home). */
export const tutorialScreen = (show, from) => screen('tutorial', show, from);

/** A level being played, and its summary: the step's level list. */
export const playScreen = (show, levels) => screen('play', show, levels);
export const summaryScreen = (show, parent) => screen('summary', show, parent);

/** Today's Sort, Profile, Leaderboards: Home. The Sorting Book: Home, or the summary it was opened from. */
export const homeChildScreen = (kind, show, home) => screen(kind, show, home);
export const bookScreen = (show, from) => screen('book', show, from);

/** What Goes Where (17.7a): opened from the Sorting Book, so Back returns to it. */
export const whereScreen = (show, book) => screen('where', show, book);

/** Sort My Item (17.7b): opened from Home, so Back returns Home. */
export const sortItemScreen = (show, home) => screen('sort-my-item', show, home);
