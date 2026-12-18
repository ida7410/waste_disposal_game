// Boot and routing between screens.
import { loadGameData, resolveDataUrl } from './data.js';
import { levelsFor, levelItemsFor, learnGroups, learnRunItems, layoutOf } from './levels.js';
import { bestAccuracy, recordLevel, setProgressLayout } from './progress.js';
import { recommendedLevel, starsFor, isCleared } from './recommend.js';
import { saveRun, loadRun, clearRun } from './run-save.js';
import { dailyItems, markDailyDone, isDailyDone, dailyResult, dailyRecord, dailyChoices, seedDailyRun } from './daily.js';
import { createRound, answer as answerItem, startRound, currentItem, isDone, summarize } from './round.js';
import { embedOptions } from './embed.js';
import { emit } from './events.js';
import { setCloseAction } from './band.js';
import { renderDailyCard } from './daily-card.js';
import { loadBook, saveBook, recordBookAnswer, mergeBooks, masteredCount } from './book.js';
import { renderBook } from './book-screen.js';
import { renderWhere } from './where-screen.js';
import { renderSortMyItem } from './sort-my-item-screen.js';
import { createFlow } from './flow.js';
import { msUntilTorontoMidnight, torontoDay } from './streak.js';

import {
  MODES,
  renderHome,
  renderTutorial,
  renderTutorialComplete,
  renderLevels,
  renderSummary,
  renderError,
  showStreakLine,
  showPoints,
  renderDailySummary,
  showDailyLines,
} from './screens.js';
import { createOnline, newRunId } from './online.js';
import { groupFromSearch } from './group.js';
import { createConsent, clearLocalData } from './privacy.js';
import { showProfile } from './profile.js';
import { renderLeaderboard } from './leaderboard-screen.js';
import { showPrivacyDialog, showNicknameDialog } from './dialogs.js';
import { applyDebugLayout } from './debug-layout.js';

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

import { serverResultText, streakLine, resumeTitle, resumeSubtitle, nextText, clearedText, allClearedText, countdownText, dailyLines, levelLines, NICKNAME_NOTE } from './text.js';

import { startQuickSort } from './modes/quick-sort.js';
import { startPrepSort, toolsForLevel } from './modes/prep-sort.js';
import { startAskQuestions } from './modes/ask-questions.js';
import { startLearnWalkthrough } from './tutorials/learn-walkthrough.js';
import { startSortWalkthrough } from './tutorials/sort-walkthrough.js';
import { backOf, homeScreen, levelsScreen, tutorialScreen, playScreen, summaryScreen, homeChildScreen, bookScreen, whereScreen, sortItemScreen } from './nav.js';
import { markTutorialSeen, stepOpensTo, tutorialSeen } from './guide/seen.js';

// Every import loaded: tell js/boot-check.js not to show its "couldn't start" screen.
document.documentElement.dataset.booted = 'true';

const root = document.getElementById('app');
// Embed mode (SPEC.md 16.5): ?embed=1 inside a host app, and which screen it opens (?entry=).
const EMBED = embedOptions(globalThis.location?.search);

let data = null;
let active = null; // Running mode, so it can be stopped when we leave.


async function boot() {
  applyDebugLayout(); // ?debug=layout: gutter lines and icon outlines (dev aid)
  root.setAttribute('aria-busy', 'true');

  try {
    data = await loadGameData(resolveDataUrl());
    // Level layout changes clear saved level progress once (SPEC.md 7.3).
    setProgressLayout(data.version);
    if (EMBED.embed) startEmbed();
    else showHome();
    connect();
  } catch (e) {
    console.error('Sortify: could not load game data.', e);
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
  void online.ensurePlayer({ group }).then((p) => {
    if (p.created) showStreak();
    void catchUpBook();
  });
}

// ---- Embed mode (SPEC.md 16.5, 16.6) ----

/** Inside a host app: ✕ on every band, the entry screen, and the content height for the host. */
function startEmbed() {
  setCloseAction(closeEmbed);
  openEntry(EMBED.entry);
  watchHeight();
  // The player's Sortify points for the host (the `points` event), as Home asks for them.
  if (onlineOn() && online.loadPlayer()) showStreak();
}

function openEntry(entry) {
  root.classList.toggle('is-daily-card', entry === 'daily');
  ({ home: showHome, continue: openContinue, today: openToday, daily: showDailyCard })[entry]?.();
}

/** entry=today: Today's Sort, resumed if it was started (e.g. on the Item of the Day card); Home once it's done. */
function openToday() {
  const saved = loadRun({ layout: layoutOf(data.version) });
  if (saved?.mode === 'daily') return startDaily({ resume: saved });
  if (isDailyDone(new Date())) return showHome();
  return startDaily();
}

/**
 * entry=continue (16.2 C): the run left half-way, else Today's Sort while it isn't done, else the next level of the
 * step with the green border on Home, else Home.
 */
function openContinue() {
  const saved = loadRun({ layout: layoutOf(data.version) });
  if (saved) return resumeRun(saved);
  if (!isDailyDone(new Date())) return startDaily();
  const step = homeSteps().find((s) => s.recommended);
  if (step) return enterLevel(step.id, step.next.level);
  return showHome();
}

// Results still being sent: ✕ waits for them (at most 2 s) so closing never loses a finished run (16.5).
const sending = new Set();
function track(promise) {
  sending.add(promise);
  void promise.finally(() => sending.delete(promise));
}
let closing = false;
async function closeEmbed() {
  if (closing) return;
  closing = true;
  if (sending.size) await Promise.race([Promise.allSettled([...sending]), new Promise((r) => setTimeout(r, 2000))]);
  closing = false;
  emit('close');
}

/** The full game for an entry: the host's open-full; with no host listening, it opens here instead. */
function openFull(entry) {
  if (!emit('open-full', { entry })) openEntry(entry);
}

/** `ready` with the content height once drawn, then `resize` whenever it changes (hosts that size the frame to fit). */
function watchHeight() {
  let last = null;
  const report = () => {
    const height = Math.ceil(root.getBoundingClientRect().height);
    if (height === last) return;
    emit(last === null ? 'ready' : 'resize', { height });
    last = height;
  };
  requestAnimationFrame(() => {
    report();
    if (typeof ResizeObserver === 'function') new ResizeObserver(report).observe(root);
  });
}

/**
 * The Item of the Day card (16.6): today's next item, answered once; the card plays Today's Sort one item at a time
 * (the same saved run as the full game, so either can carry on) and, after the fifth, shows the day's result.
 */
function showDailyCard() {
  here = HOME;
  leaveMode();
  const now = new Date();
  renderDailyCard(root, {
    view: dailyCardView(torontoDay(now), now),
    binOf: (id) => data.bins.find((b) => b.id === id) ?? null,
    onNext: showDailyCard,
    onPlayMore: () => openFull('home'),
  });
  paintSummaryLines();
}

// Today's Sort finished on the card in this page: its done view waits for the server's lines (points, streak, rank).
let cardFinished = false;

function dailyCardView(day, now) {
  if (isDailyDone(now)) return { kind: 'done', result: dailyResult(now), wait: shortNext(msUntilTorontoMidnight(now)), lines: cardFinished };
  const five = dailyItems(data.items, day);
  const saved = loadRun({ layout: layoutOf(data.version) });
  const mine = saved?.mode === 'daily' && saved.day === day ? saved : null;
  const round = startRound(createRound(five, { rng: null }), mine);
  // All five answered in the full game, but left before its summary: the card finishes the day.
  if (isDone(round)) {
    const summary = finishDailyOnCard(round, day);
    return { kind: 'done', result: dailyRecord(summary), wait: shortNext(msUntilTorontoMidnight(now)), lines: true };
  }
  const item = currentItem(round);
  return {
    kind: 'ask',
    item,
    n: round.index + 1,
    of: five.length,
    choices: dailyChoices(data.bins, item, day),
    onChoose: (binId, ms) => {
      const { round: after, result: r } = answerItem(round, binId, ms);
      bookAnswer(after);
      if (mine) saveDailyRun(after, day, mine.startedAt);
      else seedDailyRun(data.items, r, { dataVersion: data.version });
      emit('daily_answer', { itemId: item.id, correct: r.correct, n: round.index + 1, of: five.length });
      const left = five.length - after.results.length;
      if (left === 0) finishDailyOnCard(after, day);
      return { correct: r.correct, correctBin: r.correctBin, reason: r.reason, left };
    },
  };
}

function finishDailyOnCard(round, day) {
  const summary = summarize(round);
  finishDaily(summary);
  cardFinished = true;
  summaryLines = null;
  sendDaily(summary, day);
  return summary;
}

// Counts leaderboard requests: an answer for a screen already left is dropped.
let leaderboardRun = 0;

function leaveMode() {
  leaderboardRun += 1;
  active?.stop();
  active = null;
}

// Back = up one level (SPEC 16.4b, js/nav.js): each screen has a fixed parent, so Back never
// returns to a finished tutorial, game or summary by itself. `here` is the screen on show.
const HOME = homeScreen(() => showHome());
let here = HOME;
function goBack() {
  (backOf(here) ?? HOME).show();
}

// The server's lines on the summary on screen (Today's Sort, or a level). Kept, so Back to a summary shows them again.
let summaryLines = null;
function setSummaryLines(lines) {
  summaryLines = lines;
  showDailyLines(root, lines);
}
function paintSummaryLines() {
  if (summaryLines) showDailyLines(root, summaryLines);
}


// ---- Home ----

function showHome() {
  here = HOME;
  leaveMode();

  renderHome(root, {
    steps: homeSteps(),
    onOpen: openStep,
    onPlay: (mode, level) => enterLevel(mode, level),
    onProfile: onlineOn() ? openProfile : null,
    onLeaderboard: online.enabled ? () => showLeaderboard() : null,
    onBook: () => showBook(),
    onSortMyItem: showSortMyItem,
    startHere: !anyLevelCleared(),
    lead: homeLead(),
    book: bookSummary(),
  });
  if (knownBalance !== null) showPoints(root, knownBalance);
  if (onlineOn() && online.loadPlayer()) showStreak();
  if (online.enabled && !consent.given() && !privacyAsked) {
    privacyAsked = true;
    showPrivacyDialog({ onOk: acceptPrivacy, onNotNow: () => {} });
  }
}

/** One card per step on Home (SPEC.md 16.4, 17.5): its next level (the first without 2 stars), or "All cleared" with its stars. */
function homeSteps() {
  const steps = MODES.map((m) => {
    const list = levelsFor(data, m.id);
    const bestOf = (lv) => bestAccuracy(m.id, lv);
    const rec = recommendedLevel(list, bestOf);
    const totalStars = list.reduce((n, l) => n + starsFor(bestOf(l.level)), 0);
    const cleared = list.filter((l) => isCleared(bestOf(l.level))).length;
    const label = rec === null ? null : `Level ${rec}, ${levelName(m.id, rec)}`;
    return {
      id: m.id,
      name: m.name,
      blurb: m.blurb,
      ready: m.ready,
      next: rec === null ? null : { level: rec, label, line: label.replace(', ', ' · '), text: nextText(label), cleared: clearedText(cleared, list.length), stars: starsFor(bestOf(rec)) },
      allCleared: rec === null,
      allClearedText: allClearedText(totalStars),
      totalStars,
      done: cleared,
      total: list.length,
    };
  });
  // The green border (round 13): the first ready step whose levels are not all at 2 stars.
  const rec = steps.find((s) => s.ready && s.next);
  if (rec) rec.recommended = true;
  return steps;
}

/** The sorting book's progress for Home: "31 of 45 mastered" and a bar (SPEC 17.7). */
function bookSummary() {
  const book = loadBook();
  const mastered = masteredCount(book, data.items);
  const total = data.items.length;
  return { text: `${mastered} of ${total} mastered`, percent: total ? Math.round((100 * mastered) / total) : 0 };
}

/** "Start here" stays until any level in any step is cleared. */
function anyLevelCleared() {
  return MODES.some((m) => levelsFor(data, m.id).some((l) => isCleared(bestAccuracy(m.id, l.level))));
}

/**
 * The lead card on Home (SPEC.md 16.4, 17.1, 17.4): a run left half-way to resume first,
 * then Today's sort, then "Done for Today" with a countdown and practice.
 */
function homeLead() {
  const saved = loadRun({ layout: layoutOf(data.version) });
  if (saved) return resumeLead(saved);
  const now = new Date();
  if (!isDailyDone(now)) {
    return {
      title: "Today's Sort",
      subtitle: '5 items · about 1 min · keeps your streak',
      primary: { label: 'Play', onClick: () => startDaily() },
    };
  }
  // Today's result (from this device); the streak is in the header. The practice cards are below.
  const result = dailyResult(now);
  return {
    title: 'Done for Today',
    // One line: the result and the wait. The marks and the Replay button share the row below (as Today's sort's Play does).
    subtitle: result
      ? `${result.correct} of ${result.total} right · Score ${result.score} · Next in ${shortNext(msUntilTorontoMidnight(now)).slice(8)}`
      : `Counted on another device · ${shortNext(msUntilTorontoMidnight(now))}`,
    // The one-line card on short screens (460 px tall or less): "Done · 3 of 5 · Next in 2 h".
    // "Done" (the display face), then the rest in the body font. The short form drops "Next in" when the line is too wide.
    compact: result
      ? { done: 'Done', rest: ` · ${result.correct} of ${result.total} · ${nextParts(now).full}`, short: ` · ${result.correct} of ${result.total} · ${nextParts(now).short}` }
      : { done: 'Done', rest: ` · ${nextParts(now).full}`, short: ` · ${nextParts(now).short}` },
    marks: result?.marks ?? null,
    secondary: { label: "Replay Today's Items", short: 'Replay', onClick: () => startDaily({ practice: true }) },
  };
}

/** The wait until the next Toronto day: "Next in 2 h" and the short "2 h" (under one hour: "under 1 h"). */
function nextParts(now) {
  const h = Math.floor(msUntilTorontoMidnight(now) / 3600000);
  return h >= 1 ? { full: `Next in ${h} h`, short: `${h} h` } : { full: 'Next in under 1 h', short: 'under 1 h' };
}

function shortNext(ms) {
  const h = Math.floor(ms / 3600000);
  return h >= 1 ? `Next in ${h} h` : 'Next in under 1 h';
}

function resumeLead(saved) {
  const daily = saved.mode === 'daily';
  const stepName = (MODES.find((m) => m.id === saved.mode)?.name ?? '').replace(/^Step \d: /, '');
  return {
    title: daily ? "Today's Sort" : resumeTitle(stepName, levelName(saved.mode, saved.level)),
    subtitle: resumeSubtitle(saved.results.length, saved.itemIds.length),
    primary: { label: 'Resume', onClick: () => resumeRun(saved) },
    secondary: { label: 'Start Over', onClick: () => { clearRun(); showHome(); } },
  };
}

/** Continue a saved run from where it stopped (SPEC.md 17.4). */
function resumeRun(saved) {
  if (saved.mode === 'daily') return startDaily({ resume: saved });
  // The saved run's own items (a Learn the Rules run is one pick from each group, SPEC.md 7.2); if any is no longer
  // in the level, startRound starts the level fresh.
  const inLevel = new Map(levelItemsFor(data, saved.mode, saved.level).map((it) => [it.id, it]));
  const items = saved.itemIds.map((id) => inLevel.get(id));
  play(saved.mode, saved.level, items.every(Boolean) ? items : runItems(saved.mode, saved.level), false, saved);
}

/** Today's sort: the five items for today, Which Bin? style. Practice is never saved or sent (17.1). */
function startDaily({ items = dailyItems(data.items, torontoDay(new Date())), practice = false, resume = null } = {}) {
  here = homeChildScreen('daily', () => startDaily({ items, practice, resume }), HOME);
  leaveMode();
  const day = resume?.day ?? torontoDay(new Date());
  const startedAt = resume?.startedAt ?? new Date().toISOString();
  if (!practice && !resume) clearRun();
  const title = "Today's Sort";

  active = startQuickSort(root, {
    bins: data.bins,
    items,
    level: null,
    title,
    practice,
    ordered: true,
    resume,

    onAnswer: (round) => {
      bookAnswer(round);
      if (!practice) saveDailyRun(round, day, startedAt);
    },

    onExit: goBack,

    onFinish: (summary) => {
      active = null;
      summaryLines = null;
      if (!practice) finishDaily(summary);
      // Each summary sets `here` to itself when drawn, so Back from the book (which redraws it) leaves it current.
      let sum = null;
      if (practice) {
        const showSummary = () => {
          here = sum;
          renderSummary(root, {
            summary,
            title: "Today's Sort",
            binLabel,
            stars: null,
            backLabel: 'Back to Home',
            levelsButton: false,
            onReplay: () => startDaily({ practice: true }),
            onLevels: showHome,
            onHome: showHome,
          });
        };
        sum = summaryScreen(showSummary, HOME);
        showSummary();
      } else {
        // Back from the book returns to this summary (`here` is it when the book opens).
        const showSummary = () => {
          here = sum;
          renderDailySummary(root, {
            summary,
            binLabel,
            onHome: showHome,
            onReplay: () => startDaily({ practice: true }),
            onReview: summary.missed.length ? () => showBook(summary.missed.map((m) => m.id), here) : null,
          });
          paintSummaryLines();
        };
        sum = summaryScreen(showSummary, HOME);
        showSummary();
        sendDaily(summary, day);
      }
    },
  });
}

/** Today's run is saved after every answer (here or on the card), so it can be resumed on its own day (17.4). */
function saveDailyRun(round, day, startedAt) {
  saveRun({ mode: 'daily', day, dataVersion: data.version, itemIds: round.items.map((it) => it.id), results: round.results, startedAt });
}

/** Today's Sort is done: the saved run goes, and one record from the one summary (score, count and marks together). */
function finishDaily(summary) {
  clearRun();
  markDailyDone(new Date(), undefined, dailyRecord(summary));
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

function openProfile(opts = {}) {
  here = homeChildScreen('profile', () => openProfile(opts), HOME);
  leaveMode();
  showProfile(root, {
    online,
    focus: opts?.focus ?? null,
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
    if (res.ok && res.data?.streak) showStreakLine(root, res.data.streak);
    if (res.ok && res.data?.points) rememberBalance({ points: { balance: res.data.points.balance } });
  });
}

// ---- Results (SPEC.md 14.5) ----

function sendRun(mode, level, summary) {
  // Online off: no result line, and the skeleton is cleared (it never stays forever).
  if (!onlineOn()) { setSummaryLines([]); return; }
  const body = { runId: newRunId(), mode, level, dataVersion: data.version, answers: summary.answers };
  track(online.submitRun(body).then((res) => {
    if (!res.ok) {
      setSummaryLines([serverResultText(res)]);
      return;
    }
    setSummaryLines(levelLines(res.data));
    rememberBalance(res.data);
  }));
}

// The Sortify points balance on Home. It only goes up, so a slow answer can't lower it.
let knownBalance = null;

function rememberBalance(data) {
  const balance = data?.points?.balance;
  if (typeof balance !== 'number') return;
  knownBalance = Math.max(knownBalance ?? 0, balance);
  showPoints(root, knownBalance);
  emit('points', { balance: knownBalance });
}

/** Today's sort goes to the server as one daily run (SPEC.md 14.5, 17.1). Practice never does. */
function sendDaily(summary, day) {
  if (!onlineOn()) { setSummaryLines([]); return; }
  const body = { runId: newRunId(), mode: 'daily', day, dataVersion: data.version, answers: summary.answers };
  // The nickname is asked for at the same time as the run, not after it (no extra wait on the summary).
  const meAsked = online.me();
  track(online.submitRun(body).then(async (res) => {
    // Counted already (here or on another device): Home shows it as done too.
    if (res.code === 'already_played') markDailyDone(new Date());
    if (!res.ok) {
      setSummaryLines([serverResultText(res)]);
      return;
    }
    // The nickname decides whether the summary asks for one.
    const me = await meAsked;
    // On the small card the Profile can't open, so the nickname note is left out there.
    const onCard = root.classList.contains('is-daily-card');
    const lines = dailyLines(res.data, me.ok ? (me.data?.nickname ?? null) : undefined)
      .filter((line) => !(onCard && line === NICKNAME_NOTE))
      .map((line) => (line === NICKNAME_NOTE ? { text: line, onClick: openProfile } : line));
    setSummaryLines(lines);
    rememberBalance(res.data);
  }));
}


// ---- The sorting book (SPEC.md 17.7) ----

/** Record the newest answer of a run in the device book. */
function bookAnswer(round) {
  const result = round.results.at(-1);
  saveBook(recordBookAnswer(loadBook(), result, { at: Date.now(), day: torontoDay(new Date()) }));
}

/** Merge the server's copy into the device's (the union, newer latest answers kept). */
async function catchUpBook(afterMerge) {
  if (!onlineOn()) return;
  const res = await online.book();
  if (!res.ok || !res.book) return;
  saveBook(mergeBooks(loadBook(), res.book));
  if (root.querySelector('.book-screen')) afterMerge?.();
}

/** The sorting book, opened from Home or from a summary (highlight: the items missed). */
function showBook(highlight = [], from = HOME) {
  here = bookScreen(() => showBook(highlight, from), from);
  leaveMode();
  const render = () => renderBook(root, {
    items: data.items,
    bins: data.bins,
    book: loadBook(),
    flow: dataFlow(),
    highlight,
    onBack: goBack,
    onWhere: () => showWhere(here),
  });
  render();
  void catchUpBook(render);
}

/** What Goes Where (17.7a), opened from the book; Back returns to the book. */
function showWhere(book) {
  here = whereScreen(() => showWhere(book), book);
  leaveMode();
  renderWhere(root, { data, flow: dataFlow(), onBack: goBack });
}

/** Sort My Item (17.7b), opened from Home; Back returns Home. No points, nothing saved. */
function showSortMyItem() {
  here = sortItemScreen(() => showSortMyItem(), HOME);
  leaveMode();
  renderSortMyItem(root, { data, flow: dataFlow(), onBack: goBack });
}

// The question tree, indexed once per data file (the book and What Goes Where both read it).
let flowCache = null;
function dataFlow() {
  if (flowCache?.data !== data) flowCache = { data, flow: createFlow(data) };
  return flowCache.flow;
}

// ---- Tutorial introduction ----

// A mode's tutorial and its example item (one real item from items.json), or null.
// A missing piece is logged, so a broken tutorial shows up in the console.
function tutorialExample(mode) {
  const tutorial = TUTORIALS[mode];

  if (!tutorial) {
    console.error(`Sortify: no tutorial found for mode "${mode}".`);
    return null;
  }

  const example = data.items.find(
    (item) => item.id === tutorial.exampleItemId
  );

  if (!example) {
    console.error(
      `Sortify: tutorial example "${tutorial.exampleItemId}" was not found.`
    );
    return null;
  }

  return { tutorial, example };
}

/**
 * How to Play. `from` is the screen it was opened from (a level list or Home): Back returns there, and so do the
 * example and Tutorial Complete. The Replay button passes the same `from` along.
 */
function showTutorial(mode, { then = null, from = here } = {}) {
  here = tutorialScreen(() => showTutorial(mode, { then, from }), from);
  leaveMode();

  const found = tutorialExample(mode);

  if (!found) {
    showLevels(mode);
    return;
  }

  renderTutorial(root, {
    tutorial: found.tutorial,

    onStart: () => startTutorial(mode, then, from),

    // The intro's Skip counts as seeing the tutorial (SPEC 15.4). Then the player goes on to the level they chose,
    // or to the level list when the tutorial was opened from a step.
    onSkip: () => {
      markTutorialSeen(mode);
      if (then) then();
      else showLevels(mode);
    },

    onBack: goBack
  });
}


// ---- Launch the interactive tutorial example ----

/** The tutorial is finished: it counts as seen, and the completion screen offers the next step. */
function showTutorialComplete(mode, tutorial, then, path, from) {
  markTutorialSeen(mode);
  here = tutorialScreen(() => showTutorialComplete(mode, tutorial, then, path, from), from);
  renderTutorialComplete(root, {
    tutorial,
    path,
    // The band's back arrow: the screen the tutorial was opened from.
    onBack: goBack,
    onContinue: () => (then ? then() : showLevels(mode)),
    onReplay: () => showTutorial(mode, { then, from }),
    onHome: showHome
  });
}

function startTutorial(mode, then = null, from = HOME) {
  here = tutorialScreen(() => startTutorial(mode, then, from), from);
  leaveMode();

  const found = tutorialExample(mode);

  if (!found) {
    showLevels(mode);
    return;
  }

  const { tutorial, example } = found;
  // Every tutorial is a step-by-step walkthrough (SPEC 15.4): no game mode, nothing recorded. Finish opens the
  // completion screen; Skip marks the tutorial seen; the band's back arrow leaves without marking it seen.
  const onFinish = (path = null) => {
    active = null;
    showTutorialComplete(mode, tutorial, then, path, from);
  };
  const onSkip = () => {
    markTutorialSeen(mode);
    if (then) then();
    else showLevels(mode);
  };
  const common = { item: example, data, steps: tutorial.walkthrough, onFinish, onSkip, onLeave: goBack };

  if (mode === 'ask-questions') {
    active = startLearnWalkthrough(root, common);
    return;
  }

  // Which Bin? (round 28) and Bin Day (round 29): Bin Day shows the game's tool buttons.
  active = startSortWalkthrough(root, {
    ...common,
    title: `${tutorial.band}: Example`,
    tools: mode === 'prep-sort' ? toolsForLevel(data, example.binDayLevel) : null,
  });
}

// ---- Level selection ----

// The band's short title (SPEC 16.4): "Which Bin? · Basics", "Learn · Basics", "Bin Day · Basics".
function bandTitle(mode, level) {
  const short = mode === 'prep-sort' ? 'Bin Day' : mode === 'ask-questions' ? 'Learn' : 'Which Bin?';
  return `${short} · ${levelName(mode, level)}`;
}

function levelName(mode, level) {
  return levelsFor(data, mode).find((l) => l.level === level)?.name ?? `Level ${level}`;
}


function binLabel(id) {
  return data.bins.find((b) => b.id === id)?.label ?? id;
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
      tools: options.tools ?? toolsForLevel(data, options.level)
    }),

  'ask-questions': (options) =>
    startAskQuestions(root, {
      ...options,
      data
    }),
};


// A step opens to its tutorial the first time, then straight to its levels (SPEC 15.4).
function openStep(mode) {
  if (stepOpensTo(mode) === 'levels') showLevels(mode);
  else showTutorial(mode, { then: () => showLevels(mode) });
}

/** A level (from its row or its play button) shows the step's tutorial first, once, then the level (SPEC 15.4). */
function enterLevel(mode, level) {
  if (tutorialSeen(mode)) play(mode, level);
  else showTutorial(mode, { then: () => play(mode, level) });
}

function showLevels(mode) {
  here = levelsScreen(() => showLevels(mode), HOME);
  leaveMode();

  const list = levelsFor(data, mode);
  const bestOf = (lv) => bestAccuracy(mode, lv);
  const recommended = recommendedLevel(list, bestOf);

  const levels = list.map((l) => ({
    level: l.level,
    name: l.name,
    // Learn the Rules: the items one run plays, one from each group (SPEC.md 7.2).
    count: mode === 'ask-questions' ? learnGroups(l.items).length : l.items.length,
    best: bestOf(l.level),
    stars: starsFor(bestOf(l.level)),
    cleared: isCleared(bestOf(l.level)),
    recommended: l.level === recommended,
  }));

  const modeName = MODES.find((m) => m.id === mode)?.name ?? '';
  const modeInfo = MODES.find((m) => m.id === mode);
  const cleared = list.filter((l) => isCleared(bestOf(l.level))).length;
  const starsEarned = levels.reduce((n, l) => n + l.stars, 0);

  renderLevels(root, {
    modeName,
    // The band's short title, and the line under it: the step's job, and how many are cleared.
    title: modeName.replace(/^Step \d: /, ''),
    tag: `${modeInfo?.blurb ?? ''} ${cleared} of ${list.length} cleared.`.trim(),
    starsEarned,
    starsMax: 3 * list.length,
    levels,

    onPick: (level) => enterLevel(mode, level),

    onBack: goBack,

    // Allow the player to replay the tutorial at any time.
    onTutorial: () => showTutorial(mode),
  });
}

/** The general leaderboards (SPEC.md 14.7): points (week or all time) or streaks. Opens on this week's points. */
async function showLeaderboard(board = 'score', period = 'week') {
  here = homeChildScreen('leaderboard', () => showLeaderboard(board, period), HOME);
  leaveMode();
  const run = leaderboardRun;
  const draw = (state) => renderLeaderboard(root, {
    board,
    period,
    state,
    onBoard: (b) => showLeaderboard(b, period),
    onPeriod: (p) => showLeaderboard(board, p),
    onBack: goBack,
    onAddNickname: openProfile,
  });

  draw({ status: 'loading' });
  // The board and the player's own nickname are asked for together.
  const [res, meRes] = await Promise.all([online.leaderboard({ board, period }), online.me()]);
  if (run !== leaderboardRun) return;
  // "You're #N" only for a player with a nickname and a place (a score or streak above 0).
  const named = meRes.ok ? Boolean(meRes.data?.nickname) : false;
  const placed = res.ok && res.data.me && (board === 'score' ? res.data.me.score > 0 : res.data.me.current > 0);
  draw(res.ok
    ? { status: 'ready', entries: res.data.entries, me: named && placed ? res.data.me : null }
    : { status: res.reason === 'disabled' ? 'disabled' : 'error' });
}


// ---- Normal gameplay ----

/** The items of a fresh run: the whole level, or for Learn the Rules one item from each group (SPEC.md 7.2). */
function runItems(mode, level) {
  const items = levelItemsFor(data, mode, level);
  return mode === 'ask-questions' ? learnRunItems(items) : items;
}

function play(mode, level, items = runItems(mode, level), practice = false, resume = null) {
  // A level's Back is its level list (SPEC 16.4b); so is its summary's.
  here = playScreen(() => play(mode, level, items, practice, resume), levelsScreen(() => showLevels(mode), HOME));
  leaveMode();

  const title = bandTitle(mode, level);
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
    onAnswer: (round) => {
      bookAnswer(round);
      if (!practice) {
        saveRun({
          mode,
          level,
          dataVersion: data.version,
          itemIds: round.items.map((it) => it.id),
          results: round.results,
          startedAt,
        });
      }
    },

    onExit: goBack,

    onFinish: (summary) => {
      active = null;
      summaryLines = null;

      if (!practice) {
        clearRun();
        recordLevel(mode, level, summary.accuracy);
      }

      // The buttons follow the level's best stars (round 13): Next is the next level in order; the last level has
      // "Finish the Course" instead.
      const list = levelsFor(data, mode);
      const after = list[list.findIndex((l) => l.level === level) + 1] ?? null;
      let sum = null;
      const showSummary = () => {
        here = sum;
        renderSummary(root, {
          summary,
          title,
          levelName: levelName(mode, level),
          binLabel,
          stars: practice ? null : starsFor(bestAccuracy(mode, level)),
          next: after ? { label: `Next: ${levelName(mode, after.level)}`, onClick: () => play(mode, after.level) } : null,

          onPractice: () => play(mode, level, summary.missed, true),

          onReplay: () => play(mode, level),

          onLevels: () => showLevels(mode),
          onHome: showHome,
        });
        paintSummaryLines();
      };
      sum = summaryScreen(showSummary, levelsScreen(() => showLevels(mode), HOME));
      showSummary();

      // Full, non-practice levels go to the server for re-scoring (SPEC.md 14.5).
      // The summary above is already showing; this only adds a line to it.
      if (!practice) sendRun(mode, level, summary);
    }
  };

  active = (STARTERS[mode] ?? STARTERS['quick-sort'])(options);
}


boot();