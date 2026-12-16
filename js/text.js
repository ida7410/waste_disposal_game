// Player-facing copy built from data. No DOM. Keep it short and friendly.
// These phrases describe *how* to do an action; which actions an item needs
// always comes from items.json.

import { addDays } from './streak.js';

const ACTION_PHRASES = {
    pour: 'pour it out',
    scrape: 'scrape out the food',
    rinse: 'give it a quick rinse',
    lid: 'put the lid on',
    'remove-lid': 'remove the lid',
    tape: 'tape the ends',
    flip: 'check the label',
};

const CHEERS = ['Right bin!', 'Nice sorting!', 'Spot on!', 'You got it!'];

export function actionPhrase(action) {
  return ACTION_PHRASES[action] ?? action;
}

/** "Before binning: pour it out, put the lid on." or '' if nothing to do. */
export function prepSentence(steps = []) {
  if (!steps.length) return '';
  return `Before binning: ${steps.map(actionPhrase).join(', ')}.`;
}

/** Heading for a result. `n` picks a cheer so they vary without randomness. */
export function resultHeading(correct, correctBinLabel, n = 0) {
  if (correct) return CHEERS[n % CHEERS.length];
  return `Good try. The answer is ${correctBinLabel}.`;
}

// ---- Prep & Sort ----

const TOOL_LABELS = {
  empty: 'Empty', // Pour Out and Scrape as one button (round 21)
  pour: 'Pour Out',
  scrape: 'Scrape',
  rinse: 'Rinse',
  lid: 'Lid On',
  'remove-lid': 'Lid Off',
  tape: 'Tape Ends',
  flip: 'Read Label',
};

// What the player sees after doing an action. Short and the same for every item (round 21, owner's wording): the why
// is in the item's reason on the result card.
const ACTION_DONE = {
  pour: 'Emptied.',
  scrape: 'Emptied.',
  rinse: 'Rinsed.',
  lid: 'Lid on.',
  'remove-lid': 'Lid off.',
  tape: 'Ends taped.',
  flip: 'Label read.',
};

// A tap that does nothing. Empty on an empty item and Read Label a second time say nothing (owner's choice, round 21).
const NOTHING_TO_DO = {
  empty: '',
  pour: '',
  scrape: '',
  rinse: '',
  lid: 'No lid to put on.',
  'remove-lid': 'No lid to remove.',
  tape: 'Nothing to tape.',
  flip: '',
};

const STATE_WORDS = {
  liquid: 'Has liquid',
  food: 'Food inside',
  dirty: 'Dirty',
  terminals: 'Ends not taped',
};

export function toolLabel(action) {
  return TOOL_LABELS[action] ?? action;
}

export function actionDoneText(action) {
  return ACTION_DONE[action] ?? 'Done.';
}

// ---- Ask the Questions ----

/** outcome: 'correct' | 'exception' | 'gave-up' | 'missed' (js/flow.js). */
// later: { chapter, name } when a Learn the Rules walk stopped at a later chapter (SPEC.md 7.2).
export function askHeading(outcome, destinationLabel, later = null) {
  if (outcome === 'correct') return `Right! It goes to: ${destinationLabel}.`;
  if (outcome === 'later-chapter') return `Right so far. The next question is in Chapter ${later?.chapter} (${later?.name}). It goes to: ${destinationLabel}.`;
  if (outcome === 'exception') return `Good reasoning, but this one is an exception. It goes to: ${destinationLabel}.`;
  if (outcome === 'gave-up') return 'Garbage is OK when you can’t empty it.';
  return `Good try. It goes to: ${destinationLabel}.`;
}

/**
 * The level summary's online line (SPEC.md 14.5), from online.submitRun():
 * { pending } | { ok, data } | { ok: false } | { reason: 'disabled' }.
 */
// Sortify points (SPEC.md 17.2). Plain text for now.
const POINT_KIND_TEXT = {
  daily: "Today's Sort",
  dailyPerfect: "Today's sort, all right",
  streak7: '7-day streak',
  streak30: '30-day streak',
  levelFirst: 'First time clearing a level',
  stepFirst: 'First time clearing a step',
  course: 'Course complete',
  replay: 'Replayed a level',
};

export function pointKindText(kind) {
  return POINT_KIND_TEXT[kind] ?? kind;
}

/** "Sortify point" for 1, "Sortify points" otherwise. */
export function pointsLabel(n) {
  return n === 1 ? 'Sortify point' : 'Sortify points';
}

/** "+15 Sortify points." for the points paid by a run; '' if none. */
export function pointsSentence(awarded) {
  const total = (awarded ?? []).reduce((n, a) => n + a.amount, 0);
  return total > 0 ? `+${total} ${pointsLabel(total)}.` : '';
}

/** The balance, as shown in the band next to the streak. */
export function balanceText(balance) {
  return `${balance} Sortify ${balance === 1 ? 'point' : 'points'}`;
}

export const REDEEM_TEXT = {
  title: 'Redeem Points: Coming Soon',
  note: 'Spending needs a partner account. Nothing can be redeemed yet.',
};

export function serverResultText(res) {
  if (res.pending) return 'Saving your result online…';
  if (res.reason === 'disabled') return '';
  if (!res.ok) {
    if (res.code === 'stale_day') return 'That was yesterday’s sort. Today’s is ready.';
    if (res.code === 'already_played') return 'Today’s sort is already counted, on this device or another.';
    return 'Couldn’t save online.';
  }
  const n = res.data?.streak?.current ?? 0;
  const best = res.data?.best?.isNew ? ' New best!' : '';
  const points = pointsSentence(res.data?.points?.awarded);
  return `Saved online. Daily streak: ${n} ${n === 1 ? 'day' : 'days'}.${best}${rankText(res.data?.rank)}${points ? ` ${points}` : ''}`;
}

/** "You’re #2 this week for score and #3 on the streak board." From the server's ranks (SPEC.md 14.7). */
export function rankText(rank) {
  const parts = [];
  if (rank?.score?.week?.rank) parts.push(`#${rank.score.week.rank} this week for score`);
  if (rank?.score?.all?.rank) parts.push(`#${rank.score.all.rank} all time for score`);
  if (rank?.streak?.rank) parts.push(`#${rank.streak.rank} on the streak board`);
  return parts.length ? ` You’re ${parts.join(', ')}.` : '';
}

/** "Next one in 5 h 12 min": a countdown in whole minutes, rounded up (SPEC.md 17.1). */
export function countdownText(ms) {
  const mins = Math.max(1, Math.ceil(ms / 60000));
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m} min`;
  return m === 0 ? `${h} h` : `${h} h ${m} min`;
}

/** Home, inside a step's card (SPEC.md 17.5): the step's next level. */
export function nextText(label) {
  return `Next: ${label}`;
}

/** Home, inside a step's card, beside its stars (SPEC.md 17.5): how many levels are cleared. */
export function clearedText(cleared, total) {
  return `${cleared} of ${total} cleared`;
}

/** Home, inside a step's card once every level in it is cleared: its total stars. */
export function allClearedText(totalStars) {
  return `All cleared · ${totalStars} ${totalStars === 1 ? 'star' : 'stars'}`;
}

/** The resume card (SPEC.md 17.4): the step and level, then the item. */
export function resumeTitle(stepName, levelName) {
  return `${stepName} · ${levelName}`;
}

export function resumeSubtitle(answered, total) {
  return `Item ${answered + 1} of ${total}`;
}

/** Home screen streak line, from the server's streak: { current, best, lastDay }. */
export function streakLine({ current = 0, best = 0, lastDay = null, played = lastDay != null }) {
  if (!played) return 'Finish Today’s sort to start a daily streak.';
  const days = (n) => `${n} ${n === 1 ? 'day' : 'days'}`;
  if (current === 0) return `Daily streak: 0 days (best ${best}). Finish Today’s sort to start again.`;
  return `Daily streak: ${days(current)} (best ${best})`;
}

/** Profile: the player's nickname, or why they might want one. */
export function nicknameLine(nickname) {
  return nickname ? `Nickname: ${nickname}` : 'No nickname yet. Players without one won’t be shown on leaderboards.';
}

/** "The tricky one was “Is it paper or cardboard?” For this item: No." */
export function missedQuestionText(question, expectedLabels) {
  return `The tricky one was “${question}” For this item: ${expectedLabels.join(' or ')}.`;
}

/** Ask the Questions "Read label": the label is now drawn on the item; caption says what's on it. */
export function labelReadText(caption = '') {
  return caption || 'You read the label. Check the picture for what it says.';
}

/** Ask the Questions "Read label" on an item with nothing special printed on it. */
export function noLabelText() {
  return 'Nothing special on the label: no “compostable” or “biodegradable”, and no hazard symbol.';
}

/** What the item really holds, for a miss on "Is it empty?" (SPEC.md 4.3). */
export function emptyFact(state) {
  if (state.liquid === true && state.food === true) return 'It still has food and liquid in it.';
  if (state.liquid === true) return 'It still has liquid in it.';
  if (state.food === true) return 'It still has food in it.';
  return 'It’s already empty.';
}

/** Shown after "Can you empty it now? Yes": the prep, from the item's state and the prep node. */
export function prepDoneText(state, { liquidTo, scrapsLabel } = {}) {
  const parts = [];
  if (state.liquid === true) parts.push(liquidTo ? `Pour it into the ${liquidTo}.` : 'Pour it out.');
  if (state.food === true) parts.push(scrapsLabel ? `Scrape the food into the ${scrapsLabel}.` : 'Scrape out the food.');
  if (state.lid === false) parts.push('Then put the lid back on.');
  return parts.join(' ');
}

export function yesNo(answer) {
  return answer === 'yes' ? 'Yes' : 'No';
}

// The hint line for Bin Day levels 1 and 2: the next thing to do for this item (SPEC 15.3). Short and the same for
// every item (round 21, owner's wording).
const NEXT_STEP = {
  pour: 'Empty the item.',
  scrape: 'Empty the item.',
  rinse: 'Empty the item.',
  lid: 'Put the lid on.',
  'remove-lid': 'Remove the lid.',
  tape: 'Tape the ends.',
  flip: 'Read the label.',
};

/** "Put the lid on." or, when it's ready, "Ready: put it in a bin." */
export function nextStepText(pendingActions) {
  const first = pendingActions[0];
  if (!first) return 'Ready: put it in a bin.';
  return NEXT_STEP[first] ?? first;
}

export function nothingToDoText(action) {
  return NOTHING_TO_DO[action] ?? 'Nothing to do.';
}

/** Short visible chips describing the item's state, e.g. ['Has liquid', 'Lid off']. */
export function stateChips(state) {
  const chips = Object.entries(STATE_WORDS).filter(([k]) => state[k] === true).map(([, v]) => v);
  if (state.lid === false) chips.push('Lid Off');
  return chips;
}

/** The result card's short title (SPEC.md 16.4). "Can't empty it now" is a right answer with its own words. */
export function resultTitle(outcome, correct) {
  if (outcome === 'gave-up') return '✓ That’s OK';
  return correct ? '✓ Right!' : '↻ Not quite';
}

const PREP_HEADINGS = {
  correct: 'Right bin, ready to go!',
  partial: 'Right bin! One step was missed.',
  contaminated: 'Splash! It needed emptying first.',
};

export function prepHeading(outcome, correctBinLabel) {
  if (outcome === 'wrong') return `Good try. The answer is ${correctBinLabel}.`;
  return PREP_HEADINGS[outcome] ?? '';
}

/** Why leftovers matter, naming the bin that got splashed. */
export function contaminationText(binLabel) {
  return `Leftovers in the ${binLabel} soak paper and cardboard, and can spoil a whole load.`;
}

export function nextTimeSentence(pending = []) {
  if (!pending.length) return '';
  return `Next time: ${pending.map(actionPhrase).join(', ')}.`;
}

// Today's sort summary (SPEC.md 17.1): one line each for the score, the points, the streak, the rank.
/** "Rank: #2 this week, #4 all time" for the score board, or '' if there is no rank. */
export function rankLine(rank) {
  const parts = [];
  if (rank?.score?.week?.rank) parts.push(`#${rank.score.week.rank} this week`);
  if (rank?.score?.all?.rank) parts.push(`#${rank.score.all.rank} all time`);
  return parts.length ? `Rank: ${parts.join(', ')}` : '';
}

export const NICKNAME_NOTE = 'Add a nickname to appear on the boards';

/** The summary's link into the sorting book (SPEC.md 17.7). */
export function reviewLabel(missedCount) {
  return missedCount === 1 ? 'Review the one you missed' : 'Review the items you missed';
}

/** A level's summary lines (SPEC.md 14.5): the score (with "New best score!"), the points, the rank. */
export function levelLines(data) {
  // The score is in the summary's hero line ("9 of 12 right · Score 75"), so the lines start with the rest.
  const lines = data.best?.isNew ? ['New best score!'] : [];
  const paid = (data.points?.awarded ?? []).reduce((n, a) => n + a.amount, 0);
  if (paid > 0) lines.push(`+${paid} ${pointsLabel(paid)}`);
  const rank = rankLine(data.rank);
  if (rank) lines.push(rank);
  return lines;
}

/** The lines under Today's sort's summary, from the server's answer (no "Saved online"). */
export function dailyLines(data, nickname) {
  const lines = [];
  const paid = (data.points?.awarded ?? []).reduce((n, a) => n + a.amount, 0);
  if (paid > 0) lines.push(`+${paid} ${pointsLabel(paid)}`);
  const days = data.streak?.current ?? 0;
  lines.push(`Daily streak: ${days} ${days === 1 ? 'day' : 'days'}`);
  // The rank line, or (only for a player we know has no nickname) the note in its place: still three lines.
  if (nickname === null) lines.push(NICKNAME_NOTE);
  else {
    const rank = rankLine(data.rank);
    if (rank) lines.push(rank);
  }
  return lines;
}

/** A history date as "Today", "Yesterday" or "Dec 9" (SPEC.md 17.2). */
export function dayLabel(day, today) {
  if (day === today) return 'Today';
  if (day === addDays(today, -1)) return 'Yesterday';
  const [y, m, d] = day.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

// A level's heading (U3b): cleared at 70% or more, otherwise "Not cleared yet" (never "Good practice!").
export function levelHeading(accuracy, levelName) {
  return accuracy >= CLEARED_FRACTION ? `${levelName} Cleared` : 'Not Cleared Yet';
}

const CLEARED_FRACTION = 0.7;


export function percent(fraction) {
  return `${Math.round(fraction * 100)}%`;
}

/**
 * Bin Day's score line on the result card (round 25b, owner's choice): the points, then what cost points.
 * "+8", "(−2 for 2 wrong taps)"; "+10" alone when nothing was lost; "+0" alone for a wrong bin.
 */
export function scoreLineParts({ points, missedSteps = 0, wrongTaps = 0, wrongBin = false }) {
  const lost = [];
  if (!wrongBin && missedSteps) lost.push(`−${missedSteps * 5} for ${missedSteps === 1 ? 'a missed step' : `${missedSteps} missed steps`}`);
  if (!wrongBin && wrongTaps) lost.push(`−${wrongTaps} for ${wrongTaps === 1 ? 'a wrong tap' : `${wrongTaps} wrong taps`}`);
  return { score: `+${points}`, why: lost.length ? `(${lost.join(', ')})` : '' };
}
