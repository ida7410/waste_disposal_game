// The frame every game mode shares (SPEC.md 4): the top bar with progress and
// score, the feedback card with Next / See results, resume, onAnswer and the
// level events. A mode supplies its stage (what the player sees and taps), its
// scoring and what it announces; it does not build these pieces itself.
import { el, mount, announce } from '../dom.js';
import { createRound, next, isDone, summarize, score, startRound } from '../round.js';
import { emit } from '../events.js';
import { emitGuide, guideAllows } from '../guide/bus.js';
import { band, bandUnder, segmentBar, refitBand } from '../band.js';
import { binIconSvg } from '../art/bins.js';
import { cardParts } from './feedback-parts.js';
import { wholeLines } from '../scroll-fade.js';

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

  // Game screens show a segmented bar; tutorial examples show neither a counter nor a score (SPEC 15.3).
  const seg = tutorial ? null : segmentBar(cfg.items.length);
  // The score pill keeps one width (room for "Score 9999", a hidden copy under the score), so the band's title is fitted
  // once when the screen opens and never changes size as the score grows (round 14).
  const scoreText = el('span', { class: 'pill-score-now' });
  const scoreEl = el('span', { class: 'pill pill-score' }, scoreText,
    el('span', { class: 'pill-score-room', 'aria-hidden': 'true' }, 'Score 9999'));
  const nextBtn = el('button', { class: 'btn btn-primary', type: 'button', 'data-guide': 'next', onclick: nextClicked }, 'Next');
  const feedback = el('div', { class: 'feedback', hidden: true });
  let sheetEl = null; // the bottom sheet, when the screen has bins
  let header = null; // the band (its title fits again when the score changes)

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
    mountScreen({ className, stageClass, stageLabel, stage, after = [], bins = null, sheetTop = [] }) {
      // The row under the band (SPEC 16.4): "Item n of m", with the practice note and, when the title is too long, the level.
      let levelLine = null;
      const showBarLine = () => seg?.setPrefix([practice && !tutorial ? 'Practice, Not Counted' : null, levelLine].filter(Boolean).join(' · ') || null);
      header = band({
        title,
        back: { label: tutorial ? 'Back' : 'Back to Levels', onClick: exit },
        pills: tutorial ? [] : [scoreEl],
        onSplit: (lv) => { levelLine = lv; showBarLine(); },
      });
      showBarLine();
      const under = seg ? bandUnder(seg.el) : null;
      const section = el('section', { class: stageClass, 'aria-label': stageLabel }, ...stage);
      // The bottom sheet: the bins, and where the result card takes their place (SPEC 15.3, U3 item 5).
      if (bins) sheetEl = el('div', { class: 'sheet' }, ...sheetTop, bins, feedback);
      mount(root, el('div', { class: className }, header, under, section, ...after, sheetEl ?? bins));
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
      sheetEl?.classList.remove('is-result');
      if (sheetEl) sheetEl.style.height = '';
      if (markStageFeedback) root.querySelector('.stage')?.classList.remove('has-feedback');
      seg?.mark(round.index);
      scoreText.textContent = `Score ${score(round)}`;
      refitBand(header);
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
    showFeedback({ correct, heading, short = null, chip = null, reason, top = [], bottom = [], tip = null, speech }) {
      // The sheet keeps its height while the result shows, so the item above never moves; the result card fills the
      // tray (the tool row and the bins), its content centred with equal padding above and below (ui-fixes-3, point 9).
      const sheetHeight = sheetEl ? sheetEl.getBoundingClientRect().height : 0;
      if (sheetEl && sheetHeight) sheetEl.style.height = `${sheetHeight}px`;
      feedback.className = `feedback ${correct ? 'is-good' : 'is-try'}`;
      // The short heading and the bin once, as a chip, on one line (SPEC 16.4, the reference).
      const head = el('div', { class: 'feedback-hd' },
        el('h2', { class: 'feedback-title' }, short ?? `${correct ? '✓' : '↻'} ${heading}`),
        chip ? binChip(chip) : null);
      // The middle (the reason and the notes) is its own box, so a long one scrolls inside the card and the heading and
      // Next stay on screen (short screens, round 4).
      const body = el('div', { class: 'feedback-body' }, ...cardParts([
        ...top,
        el('p', { class: 'feedback-reason' }, reason),
        ...bottom,
        tip ? tipBlock(tip) : null,
      ]));
      feedback.replaceChildren(...cardParts([head, body, nextBtn]));
      feedback.hidden = false;
      // The reason (and notes) scroll in whole lines, with a fade while there is more (round 6).
      // After the bins are hidden (is-result): the box is measured with the room the result card really has.
      sheetEl?.classList.add('is-result');
      wholeLines(body, 'Reason and notes');
      if (markStageFeedback) root.querySelector('.stage')?.classList.add('has-feedback');
      scoreText.textContent = `Score ${score(round)}`;
      refitBand(header);
      nextBtn.textContent = nextLabel();
      announce(speech);
      nextBtn.focus({ preventScroll: true });
    },
  };

  return frame;
}

// The bin chip on a result card: the bin's icon and name on its colour.
function binChip({ id, label, color }) {
  return el('span', { class: 'binchip', style: { '--bin-color': color ?? '#5f6b7a' } },
    el('span', { class: 'binchip-icon', html: binIconSvg(id) }), el('span', {}, label));
}

// "Good to know": the exit leaf's note, closed by default (SPEC 16.4). Only shown when there is a note.
function tipBlock(text) {
  const panel = el('p', { class: 'tip-text', hidden: true }, text);
  const btn = el('button', { class: 'tip-toggle', type: 'button', 'aria-expanded': 'false' }, 'Good to Know');
  btn.addEventListener('click', () => {
    const open = btn.getAttribute('aria-expanded') !== 'true';
    btn.setAttribute('aria-expanded', String(open));
    panel.hidden = !open;
  });
  return el('div', { class: 'tip' }, btn, panel);
}
