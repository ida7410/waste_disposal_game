// Boot and routing between screens.
import { loadGameData, resolveDataUrl } from './data.js';
import { itemsForLevel } from './round.js';
import { bestAccuracy, recordLevel, isUnlocked, UNLOCK_ACCURACY } from './progress.js';
import { loadStreak, recordFinishedLevel, streakForDisplay, torontoDay } from './streak.js';

import {
  MODES,
  renderHome,
  renderTutorial,
  renderTutorialComplete,
  renderLevels,
  renderSummary,
  renderError,
  showAccountLine,
  showServerResult
} from './screens.js';
import { renderAccount, playerName } from './account-screen.js';
import { createOnline, signInCodeFromHash, newRunId } from './online.js';

// The one online client (SPEC.md 14). With no API configured it never makes a request.
const online = createOnline();

import { TUTORIALS } from './tutorials/tutorial-data.js';

import { percent, serverResultText } from './text.js';

import { startQuickSort } from './modes/quick-sort.js';
import { startPrepSort } from './modes/prep-sort.js';
import { startAskQuestions } from './modes/ask-questions.js';

// Every import loaded: tell js/boot-check.js not to show its "couldn't start" screen.
document.documentElement.dataset.booted = 'true';

const root = document.getElementById('app');

let data = null;
let active = null; // Running mode, so it can be stopped when we leave.


async function boot() {
  root.setAttribute('aria-busy', 'true');

  try {
    data = await loadGameData(resolveDataUrl());
    showHome();
    void online.flushOutbox(); // runs saved while offline (SPEC.md 14.5)
  } catch (e) {
    console.error('SortRight: could not load game data.', e);
    renderError(root, { onRetry: boot });
  } finally {
    root.removeAttribute('aria-busy');
  }
}


function leaveMode() {
  active?.stop();
  active = null;
}


// ---- Home ----

function showHome() {
  leaveMode();

  // Selecting a game now opens its tutorial first.
  // The local daily streak (SPEC.md 14.3), shown as plain text.
  const streak = streakForDisplay(loadStreak(), torontoDay());
  renderHome(root, {
    onMode: showTutorial,
    streak,
    onTestAccount: online.testAccountsAvailable ? showAccount : null,
  });

  // Opened from a sign-in link? Use it once. Otherwise, if already signed in
  // with a test account, say so once the server answers. Never awaited.
  if (linkCode) {
    const code = linkCode;
    linkCode = null;
    void signInFromLink(code);
  } else if (online.enabled && online.loadPlayer()) {
    void online.me().then((res) => {
      if (res.ok && res.data?.kind === 'test') showAccountLine(root, `Signed in as ${playerName(res.data)}`);
    });
  }
}

// ---- Results (SPEC.md 14.5) ----

function sendRun(mode, level, summary) {
  if (!online.enabled) return;
  const body = { runId: newRunId(), mode, level, dataVersion: data.version, answers: summary.answers };
  showServerResult(root, serverResultText({ pending: true }));
  void online.submitRun(body).then((res) => {
    showServerResult(root, serverResultText(res));
    void online.flushOutbox(); // and anything still waiting from before
  });
}

// ---- Sign-in links (SPEC.md 14.4, way 2): …/#signin=<code> ----

// Take the code out of the address bar the moment the game starts, so it
// doesn't stay visible, get bookmarked or get shared by accident.
let linkCode = takeLinkCode();

// A link opened in a tab that already has the game is only a "#" change, not
// a new page load, so the game wouldn't notice it without this.
globalThis.addEventListener?.('hashchange', () => {
  const code = takeLinkCode();
  if (!code || !data) return;
  linkCode = code;
  showHome();
});

function takeLinkCode() {
  const code = signInCodeFromHash(globalThis.location?.hash);
  if (code) history.replaceState(null, '', location.pathname + location.search);
  return code;
}

const LINK_FAILED = {
  invalid: 'That sign-in link didn’t work. Ask for a new one.',
  offline: 'Couldn’t sign in: can’t reach the server. Open the link again later.',
  timeout: 'Couldn’t sign in: the server took too long. Open the link again later.',
};

async function signInFromLink(code) {
  if (!online.testAccountsAvailable) return;
  showAccountLine(root, 'Signing in…');
  const res = await online.signInWithCode(code);
  showAccountLine(root, res.ok
    ? `Signed in as ${playerName(res.me)}`
    : LINK_FAILED[res.reason] ?? 'Couldn’t sign in. Try the link again later.');
}

function showAccount() {
  leaveMode();
  renderAccount(root, { online, onBack: showHome });
}


// ---- Tutorial introduction ----

function showTutorial(mode) {
  leaveMode();

  const tutorial = TUTORIALS[mode];

  if (!tutorial) {
    console.error(`SortRight: no tutorial found for mode "${mode}".`);
    showLevels(mode);
    return;
  }

  const example = data.items.find(
    (item) => item.id === tutorial.exampleItemId
  );

  if (!example) {
    console.error(
      `SortRight: tutorial example "${tutorial.exampleItemId}" was not found.`
    );
    showLevels(mode);
    return;
  }

  renderTutorial(root, {
    tutorial,

    onStart: () => startTutorial(mode),

    onSkip: () => showLevels(mode),

    onBack: showHome
  });
}


// ---- Launch the interactive tutorial example ----

function startTutorial(mode) {
  leaveMode();

  const tutorial = TUTORIALS[mode];

  if (!tutorial) {
    showLevels(mode);
    return;
  }

  // Find the example item in the existing items.json data.
  const example = data.items.find(
    (item) => item.id === tutorial.exampleItemId
  );

  if (!example) {
    console.error(
      `SortRight: tutorial example "${tutorial.exampleItemId}" was not found.`
    );
    showLevels(mode);
    return;
  }

  // The tutorial runs one real item through the existing game mode.
  const options = {
    items: [example],
    level: example.level,
    title: tutorial.name,

    // Tutorial examples must not count towards level progress.
    practice: true,
    tutorial: true,

    // Leaving the example returns to its tutorial introduction.
    onExit: () => showTutorial(mode),

    // Completing the example opens the tutorial completion screen.
    onFinish: () => {
      active = null;

      renderTutorialComplete(root, {
        tutorial,

        onContinue: () => showLevels(mode),

        onReplay: () => showTutorial(mode),

        onHome: showHome
      });
    }
  };

  // Prep & Sort only needs the tools required by its example item.
  if (mode === 'prep-sort') {
    options.tools = data.actions.filter((action) =>
      (example.steps ?? []).includes(action)
    );
  }

  const starter = STARTERS[mode];

  if (!starter) {
    console.error(`SortRight: unknown game mode "${mode}".`);
    showLevels(mode);
    return;
  }

  active = starter(options);
}


// ---- Level selection ----

function levelName(level) {
  return data.levels.find((l) => l.level === level)?.name ?? `Level ${level}`;
}


function binLabel(id) {
  return data.bins.find((b) => b.id === id)?.label ?? id;
}


/** Tools for a level: every action any of its items needs, in the data's action order. */
function toolsForLevel(level) {
  const levelItems = itemsForLevel(data.items, level);

  return data.actions.filter((a) =>
    levelItems.some((it) => it.steps.includes(a))
  );
}


function levelOrder() {
  return data.levels.map((l) => l.level);
}


// The three existing gameplay functions.
const STARTERS = {
  'quick-sort': (options) =>
    startQuickSort(root, {
      ...options,
      bins: data.bins
    }),

  'prep-sort': (options) =>
    startPrepSort(root, {
      ...options,
      data,
      tools: options.tools ?? toolsForLevel(options.level)
    }),

  'ask-questions': (options) =>
    startAskQuestions(root, {
      ...options,
      data
    }),
};


function showLevels(mode) {
  leaveMode();

  const order = levelOrder();

  const levels = data.levels.map((l, i) => ({
    level: l.level,
    name: l.name,
    count: itemsForLevel(data.items, l.level).length,
    best: bestAccuracy(mode, l.level),
    unlocked: isUnlocked(mode, l.level, order),
    lockHint: i > 0
      ? `Get ${percent(UNLOCK_ACCURACY)} on Level ${order[i - 1]} to unlock.`
      : '',
  }));

  const modeName = MODES.find((m) => m.id === mode)?.name ?? '';

  renderLevels(root, {
    modeName,
    levels,

    onPick: (level) => play(mode, level),

    onBack: showHome,

    // Allow the player to replay the tutorial at any time.
    onTutorial: () => showTutorial(mode)
  });
}


// ---- Normal gameplay ----

/** After a level: did it just unlock the next one, or what's still needed? */
function unlockNoteFor(mode, level, wasUnlocked) {
  const order = levelOrder();
  const nextLevel = order[order.indexOf(level) + 1];

  if (nextLevel === undefined) return null;

  if (isUnlocked(mode, nextLevel, order)) {
    return wasUnlocked
      ? null
      : {
          unlocked: true,
          text: `🔓 Level ${nextLevel}: ${levelName(nextLevel)} is unlocked!`
        };
  }

  return {
    unlocked: false,
    text: `Get ${percent(UNLOCK_ACCURACY)} to unlock Level ${nextLevel}.`
  };
}


function play(mode, level, items = itemsForLevel(data.items, level), practice = false) {
  leaveMode();

  const title = `Level ${level}: ${levelName(level)}`;

  const order = levelOrder();
  const nextLevel = order[order.indexOf(level) + 1];

  const options = {
    items,
    level,
    title,
    practice,

    onExit: () => showLevels(mode),

    onFinish: (summary) => {
      active = null;

      const wasUnlocked =
        nextLevel === undefined || isUnlocked(mode, nextLevel, order);

      if (!practice) {
        recordLevel(mode, level, summary.accuracy);
        // A full, non-practice level in any mode counts for the daily streak,
        // whatever the accuracy. Tutorials and practice rounds don't get here.
        recordFinishedLevel();
      }

      renderSummary(root, {
        summary,
        title,
        binLabel,

        unlockNote: practice
          ? null
          : unlockNoteFor(mode, level, wasUnlocked),

        onPractice: () => play(mode, level, summary.missed, true),

        onReplay: () => play(mode, level),

        onLevels: () => showLevels(mode)
      });

      // Full, non-practice levels go to the server for re-scoring (SPEC.md 14.5).
      // The summary above is already showing; this only adds a line to it.
      if (!practice) sendRun(mode, level, summary);
    }
  };

  active = (STARTERS[mode] ?? STARTERS['quick-sort'])(options);
}


boot();