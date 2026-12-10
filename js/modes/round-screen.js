// The frame every game mode shares (SPEC.md 4): the top bar with progress and
// score, the feedback card with Next / See results, resume, onAnswer and the
// level events. A mode supplies its stage (what the player sees and taps), its
// scoring and what it announces; it does not build these pieces itself.
import { el, mount, announce } from '../dom.js';
import { createRound, next, isDone, summarize, score, startRound } from '../round.js';
import { emit } from '../events.js';
import { emitGuide, guideAllows } from '../guide/bus.js';

/**
 * cfg: { mode, level, title, items, practice, tutorial, ordered, resume,
 *        onAnswer, onExit, onFinish, onStop, markStageFeedback }
 * onStop(): the mode's cleanup (listeners, the workstation); called on exit and at the end.
 * markStageFeedback: add the `has-feedback` class to the stage while feedback shows (Quick Sort).
 */
export function createRoundFrame(root, cfg) {
  const {
    mode, level, title, practice = false, tutorial = false, ordered = false, resume = null,
    onAnswer = null, onExit, onFinish, onStop = () => {}, markStageFeedback = false,
  } = cfg;
  let round = startRound(createRound(cfg.items, { level, practice, rng: resume || ordered ? null : undefined }), resume);
  let answered = false;
  let shownAt = 0;
  let showItem = () => {};

  const progressEl = el('span', { class: 'pill' });
  const scoreEl = el('span', { class: 'pill' });
  const nextBtn = el('button', { class: 'btn btn-primary', type: 'button', 'data-guide': 'next', onclick: nextClicked }, 'Next');
  const feedback = el('div', { class: 'feedback', hidden: true });

  const elapsed = () => Math.round(performance.now() - shownAt);

  const exit = () => {
    onStop();
    onExit();
  };

  function nextLabel() {
    if (tutorial) return 'Finish tutorial';
    return round.index + 1 >= round.items.length ? 'See results' : 'Next';
  }

  function nextClicked() {
    if (!guideAllows('next')) return;
    goNext();
    emitGuide('next', 'next');
  }

  function goNext() {
    round = next(round);
    if (!isDone(round)) return showItem();
    const summary = summarize(round);
    onStop();
    emit('level_end', {
      mode, level, practice, correct: summary.correct, total: summary.total,
      accuracy: summary.accuracy, score: summary.score,
    });
    onFinish(summary);
  }

  const frame = {
    feedback,
    stop: onStop,

    get round() {
      return round;
    },

    /** Builds the top bar and the stage. `stage` holds the mode's nodes (include frame.feedback). */
    mountScreen({ className, stageClass, stageLabel, stage, after = [], bins = null }) {
      const header = el('header', { class: 'topbar' },
        el('button', { class: 'btn btn-ghost', type: 'button', onclick: exit }, tutorial ? '‹ Tutorial' : '‹ Levels'),
        el('h1', { class: 'topbar-title', tabindex: '-1', 'data-autofocus': true },
          tutorial ? `${title}: tutorial` : practice ? `${title}: practice` : title),
        progressEl, scoreEl);
      const section = el('section', { class: stageClass, 'aria-label': stageLabel }, ...stage);
      mount(root, el('div', { class: className }, header, section, ...after, bins));
    },

    /** Emits level_start and shows the first item. */
    start(showFirst) {
      showItem = showFirst;
      emit('level_start', { mode, level, practice, count: round.items.length });
      showItem();
    },

    /** Resets the per-item state, hides the feedback and updates the pills. */
    beginItem() {
      answered = false;
      feedback.hidden = true;
      if (markStageFeedback) root.querySelector('.stage')?.classList.remove('has-feedback');
      progressEl.textContent = `${round.index + 1} / ${round.items.length}`;
      scoreEl.textContent = `Score ${score(round)}`;
      shownAt = performance.now();
    },

    isAnswered() {
      return answered;
    },

    /** Milliseconds since the current item was shown. */
    elapsed,

    /** Locks the item for one answer. Returns the time it took (ms), or null if it can't be answered now. */
    lock() {
      if (answered || isDone(round)) return null;
      answered = true;
      return elapsed();
    },

    /** Stores the round after an answer and tells the caller (for saving the run). */
    commit(newRound) {
      round = newRound;
      onAnswer?.(round);
    },

    /** Replaces the round without counting an answer (Prep & Sort's "carry it"). */
    setRound(newRound) {
      round = newRound;
    },

    emitResult(fields) {
      emit('item_result', { mode, level, ...fields });
    },

    /**
     * The feedback card: title, the mode's `top` nodes, the reason, the mode's `bottom` nodes, Next.
     * `speech` is what screen readers say.
     */
    showFeedback({ correct, heading, reason, top = [], bottom = [], speech }) {
      feedback.className = `feedback ${correct ? 'is-good' : 'is-try'}`;
      feedback.replaceChildren(
        el('h2', { class: 'feedback-title' }, `${correct ? '✓' : '↻'} ${heading}`),
        ...top.filter(Boolean),
        el('p', { class: 'feedback-reason' }, reason),
        ...bottom.filter(Boolean),
        nextBtn);
      feedback.hidden = false;
      if (markStageFeedback) root.querySelector('.stage')?.classList.add('has-feedback');
      scoreEl.textContent = `Score ${score(round)}`;
      nextBtn.textContent = nextLabel();
      announce(speech);
      nextBtn.focus({ preventScroll: true });
    },
  };

  return frame;
}
