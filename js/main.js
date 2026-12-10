// Boot and routing between screens.
import { loadGameData, resolveDataUrl } from './data.js';
import { levelsFor, levelItemsFor, chapterOfItem, layoutOf } from './levels.js';
import { bestAccuracy, recordLevel, setProgressLayout } from './progress.js';
import { recommendedLevel, tipFor, starsFor, isCleared } from './recommend.js';
import { saveRun, loadRun, clearRun } from './run-save.js';

import {
  MODES,
  renderHome,
  renderTutorial,
  renderTutorialComplete,
  renderLevels,
  renderSummary,
  renderError,
  showStreakLine,
  showServerResult
} from './screens.js';
import { createOnline, newRunId } from './online.js';
import { groupFromSearch } from './group.js';
import { createConsent, clearLocalData } from './privacy.js';
import { showProfile } from './profile.js';
import { renderLeaderboard } from './leaderboard-screen.js';
import { showPrivacyDialog, showNicknameDialog } from './dialogs.js';

// The one online client (SPEC.md 14). With no API configured it never makes a request.
const online = createOnline();
// Nothing goes online until the player taps OK on the privacy note (SPEC.md 14.8).
let consent = createConsent();
const onlineOn = () => online.enabled && consent.given();
// The QR link's group tag, read once: it is only sent when the player is made.
const group = groupFromSearch(globalThis.location?.search);
// The privacy pop-up shows once per visit until OK; "Not now" waits for the next visit.
let privacyAsked = false;

import { TUTORIALS } from './tutorials/tutorial-data.js';

import { serverResultText, streakLine, tipText, resumeTitle, resumeSubtitle, nextText, clearedText, allClearedText } from './text.js';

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
    // Level layout changes clear saved level progress once (SPEC.md 7.3).
    setProgressLayout(data.version);
    showHome();
    connect();
  } catch (e) {
    console.error('SortRight: could not load game data.', e);
    renderError(root, { onRetry: boot });
  } finally {
    root.removeAttribute('aria-busy');
  }
}


/**
 * Each device gets an anonymous player the first time it goes online
 * (e.g. from a venue's QR code); ?group=… in the link tags it. Never awaited.
 */
function connect() {
  if (!onlineOn()) return;
  void online.ensurePlayer({ group }).then((p) => { if (p.created) showStreak(); });
}

// Counts leaderboard requests: an answer for a screen already left is dropped.
let leaderboardRun = 0;

function leaveMode() {
  leaderboardRun += 1;
  active?.stop();
  active = null;
}


// ---- Home ----

function showHome() {
  leaveMode();

  renderHome(root, {
    steps: homeSteps(),
    onOpen: showLevels,
    onPlay: (mode, level) => play(mode, level),
    onProfile: onlineOn() ? openProfile : null,
    onLeaderboard: online.enabled ? () => showLeaderboard() : null,
    startHere: !anyLevelCleared(),
    lead: resumeLead(),
  });
  if (onlineOn() && online.loadPlayer()) showStreak();
  if (online.enabled && !consent.given() && !privacyAsked) {
    privacyAsked = true;
    showPrivacyDialog({ onOk: acceptPrivacy, onNotNow: () => {} });
  }
}

/** One card per step on Home (SPEC.md 16.4, 17.5): its next level, or "All cleared" with its stars. */
function homeSteps() {
  return MODES.map((m) => {
    const list = levelsFor(data, m.id);
    const bestOf = (lv) => bestAccuracy(m.id, lv);
    const rec = recommendedLevel(list, bestOf);
    const totalStars = list.reduce((n, l) => n + starsFor(bestOf(l.level)), 0);
    const cleared = list.filter((l) => isCleared(bestOf(l.level))).length;
    const label = rec === null ? null : `${unitName(m.id)} ${rec}, ${levelName(m.id, rec)}`;
    return {
      id: m.id,
      name: m.name,
      blurb: m.blurb,
      ready: m.ready,
      next: rec === null ? null : { level: rec, label, text: nextText(label), cleared: clearedText(cleared, list.length), stars: starsFor(bestOf(rec)) },
      allCleared: rec === null,
      allClearedText: allClearedText(totalStars),
    };
  });
}

/** "Start here" stays until any level in any step is cleared. */
function anyLevelCleared() {
  return MODES.some((m) => levelsFor(data, m.id).some((l) => isCleared(bestAccuracy(m.id, l.level))));
}

/** The lead card (SPEC.md 16.4, 17.4): only a run left half-way. Nothing to resume, no card. */
function resumeLead() {
  const saved = loadRun({ layout: layoutOf(data.version) });
  if (!saved) return null;
  return {
    title: resumeTitle(MODES.find((m) => m.id === saved.mode)?.name.replace(/^Step d: /, '') ?? '', levelName(saved.mode, saved.level)),
    subtitle: resumeSubtitle(saved.results.length, saved.itemIds.length),
    primary: { label: 'Resume', onClick: () => resumeRun(saved) },
    secondary: { label: 'Start over', onClick: () => { clearRun(); showHome(); } },
  };
}

/** Continue a saved run from where it stopped (SPEC.md 17.4). */
function resumeRun(saved) {
  play(saved.mode, saved.level, levelItemsFor(data, saved.mode, saved.level), false, saved);
}

function acceptPrivacy() {
  consent.give();
  showHome();
  connect();
  showNicknameDialog({
    save: async (nickname) => {
      const p = await online.ensurePlayer({ group });
      return p.ok ? online.setNickname(nickname) : p;
    },
  });
}

function openProfile() {
  leaveMode();
  showProfile(root, {
    online,
    onHome: showHome,
    // The server has deleted the player: clear this device too (SPEC.md 14.8).
    onDeleted: () => {
      clearLocalData();
      consent = createConsent();
      privacyAsked = false;
    },
  });
}

/** The daily streak lives on the server (SPEC.md 14.6): show it once it answers. */
function showStreak() {
  void online.me().then((res) => {
    if (res.ok && res.data?.streak) showStreakLine(root, streakLine(res.data.streak));
  });
}

// ---- Results (SPEC.md 14.5) ----

function sendRun(mode, level, summary) {
  if (!onlineOn()) return;
  const body = { runId: newRunId(), mode, level, dataVersion: data.version, answers: summary.answers };
  showServerResult(root, serverResultText({ pending: true }));
  void online.submitRun(body).then((res) => showServerResult(root, serverResultText(res)));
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

  // The tutorial runs one real item through the existing game mode. Learn the Rules
  // counts by chapter, so its level is the example's chapter.
  const options = {
    items: [example],
    level: mode === 'ask-questions' ? chapterOfItem(data, example) : example.level,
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

/** Learn the Rules counts chapters; the other steps count levels (SPEC.md 7). */
function unitName(mode) {
  return mode === 'ask-questions' ? 'Chapter' : 'Level';
}

function levelName(mode, level) {
  return levelsFor(data, mode).find((l) => l.level === level)?.name ?? `Level ${level}`;
}


function binLabel(id) {
  return data.bins.find((b) => b.id === id)?.label ?? id;
}


/** Tools for a level: every action any of its items needs, in the data's action order. */
function toolsForLevel(level) {
  const items = levelItemsFor(data, 'prep-sort', level);

  return data.actions.filter((a) =>
    items.some((it) => it.steps.includes(a))
  );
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

  const list = levelsFor(data, mode);
  const bestOf = (lv) => bestAccuracy(mode, lv);
  const recommended = recommendedLevel(list, bestOf);

  const levels = list.map((l) => {
    const tip = tipFor(list, l.level, bestOf);
    return {
      level: l.level,
      name: l.name,
      count: l.items.length,
      best: bestOf(l.level),
      stars: starsFor(bestOf(l.level)),
      recommended: l.level === recommended,
      tip: tip ? tipText(tip) : '',
    };
  });

  const modeName = MODES.find((m) => m.id === mode)?.name ?? '';

  renderLevels(root, {
    modeName,
    unit: unitName(mode),
    levels,

    onPick: (level) => play(mode, level),

    onBack: showHome,

    // Allow the player to replay the tutorial at any time.
    onTutorial: () => showTutorial(mode),
  });
}

/** The general leaderboards (SPEC.md 14.7): points (week or all time) or streaks. Opens on this week's points. */
async function showLeaderboard(board = 'points', period = 'week') {
  leaveMode();
  const run = leaderboardRun;
  const draw = (state) => renderLeaderboard(root, {
    board,
    period,
    state,
    onBoard: (b) => showLeaderboard(b, period),
    onPeriod: (p) => showLeaderboard(board, p),
    onBack: showHome,
  });

  draw({ status: 'loading' });
  const res = await online.leaderboard({ board, period });
  if (run !== leaderboardRun) return;
  draw(res.ok
    ? { status: 'ready', entries: res.data.entries, me: res.data.me }
    : { status: res.reason === 'disabled' ? 'disabled' : 'error' });
}


// ---- Normal gameplay ----

function play(mode, level, items = levelItemsFor(data, mode, level), practice = false, resume = null) {
  leaveMode();

  const title = `${unitName(mode)} ${level}: ${levelName(mode, level)}`;
  // One run in progress at a time (SPEC.md 17.4): a fresh full level replaces the saved one.
  if (!practice && !resume) clearRun();
  const startedAt = resume?.startedAt ?? new Date().toISOString();

  const options = {
    items,
    level,
    title,
    practice,
    resume,

    // Full level runs are saved after every answer (17.4); practice runs are not.
    onAnswer: practice ? null : (round) => saveRun({
      mode,
      level,
      dataVersion: data.version,
      itemIds: round.items.map((it) => it.id),
      results: round.results,
      startedAt,
    }),

    onExit: () => showLevels(mode),

    onFinish: (summary) => {
      active = null;

      if (!practice) {
        clearRun();
        recordLevel(mode, level, summary.accuracy);
      }

      renderSummary(root, {
        summary,
        title,
        binLabel,
        stars: practice ? null : starsFor(bestAccuracy(mode, level)),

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