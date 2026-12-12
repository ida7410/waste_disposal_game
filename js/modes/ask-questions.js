// Ask the Questions (SPEC.md 4.3): walk the question tree from flowStart.
// Yes/No for questions, one button per option for the "What is it mostly?"
// choice, and the two-part "Is it empty?" prep node. Stops at a leaf, or at
// the first answer that leaves every fair route. Keys: Y / N, or 1-4.
import { el, announce } from '../dom.js';
import { record, currentItem } from '../round.js';
import { createFlow, nodeById, startWalk, answerWalk, currentPrompt, destinationOf, allPrompts } from '../flow.js';
import { scoreQuestions } from '../scoring.js';
import { askHeading, missedQuestionText, emptyFact, prepDoneText } from '../text.js';
import { drawPrepItem, drawWithLabelShowing, labelWord } from '../art/prep-art.js';
import { createItemState } from '../state.js';
import { createRoundFrame } from './round-screen.js';
import { wholeLines } from '../scroll-fade.js';
import { emitGuide, guideAllows, targetOf } from '../guide/bus.js';

const MODE = 'ask-questions';

// resume and onAnswer: see startQuickSort.
export function startAskQuestions(root, { data, items, level, title, practice = false, tutorial = false, resume = null, onAnswer = null, onExit, onFinish }) {
  const flow = createFlow(data);
  const binOf = (id) => data.bins.find((b) => b.id === id);
  const scrapsLabel = binOf(flow.prepNode?.scrapsTo)?.label;
  let walk = null;
  let prompt = null;

  const artEl = el('div', { class: 'item ask-art', 'aria-hidden': 'true' });
  const nameEl = el('p', { class: 'item-name' });
  // Same habit as Prep & Sort: the label only shows once the player checks it.
  const labelBtn = el('button', { class: 'btn-link', type: 'button', onclick: readLabel }, 'Read label');
  // After "Read label" (round 13 fixes 4): the picture and name move to the left half of the item card and this light
  // green box shows the label's word on the right; the link goes away. The card keeps about the same height.
  const labelBox = el('p', { class: 'label-box', hidden: true });
  const trailEl = el('ol', { class: 'trail', 'aria-label': 'Your answers' });
  const qNum = el('p', { class: 'card-kicker' });
  const qText = el('h2', { class: 'question-text', id: 'ask-q' });
  const qNote = el('p', { class: 'question-note' });
  const answersEl = el('div', { class: 'answers' });
  const qCard = el('section', { class: 'question', 'aria-labelledby': 'ask-q', 'data-guide': 'question' }, qNum, qText, qNote, answersEl);

  const itemEl = el('div', { class: 'ask-item', 'data-guide': 'item' }, artEl, el('div', { class: 'ask-item-info' }, nameEl, labelBtn), labelBox);

  const frame = createRoundFrame(root, { mode: MODE, level, title, items, practice, tutorial, resume, onAnswer, onExit, onFinish, onStop: stop });

  frame.mountScreen({
    className: 'screen play ask',
    stageClass: 'stage ask-stage',
    stageLabel: 'Item',
    stage: [itemEl, trailEl, qCard],
    // The result card sits under the stage (round 5), so it is never cut off by the stage's room on short screens.
    after: [frame.feedback],
  });

  const onKey = (e) => {
    if (!prompt || e.target.closest?.('input, textarea')) return;
    const k = e.key.toLowerCase();
    const byKey = prompt.kind === 'choice'
      ? prompt.options[Number(k) - 1]
      : prompt.options.find((o) => (k === 'y' && o.answer === 'yes') || (k === 'n' && o.answer === 'no'));
    if (byKey) respond(byKey.answer);
  };
  document.addEventListener('keydown', onKey);
  const tallScreen = globalThis.matchMedia?.('(min-height: 461px)') ?? null;
  let relockQueued = false;
  function relock() {
    if (relockQueued) return;
    relockQueued = true;
    requestAnimationFrame(() => { relockQueued = false; lockArt(); });
  }
  globalThis.addEventListener?.('resize', relock);
  tallScreen?.addEventListener?.('change', relock);
  // The game font changes the card's height once it has loaded.
  globalThis.document?.fonts?.ready?.then(relock);

  frame.start(showItem);

  function showItem() {
    const item = currentItem(frame.round);
    walk = startWalk(flow, item, level);
    artEl.innerHTML = drawPrepItem(item, createItemState(item)).svg;
    nameEl.textContent = item.name;
    labelBtn.disabled = false;
    labelBtn.hidden = false;
    labelBox.hidden = true;
    itemEl.classList.remove('is-label-read');
    trailEl.replaceChildren();
    qCard.hidden = false;
    frame.beginItem();
    lockArt();
    showPrompt(`Item ${frame.round.index + 1} of ${frame.round.items.length}: ${item.name}.`);
  }

  // Items whose steps include "flip" have a label worth reading (it's drawn
  // once read); every other item says there's nothing special on it.
  function readLabel() {
    const item = walk?.item;
    if (!item) return;
    const hasLabel = Array.isArray(item.steps) && item.steps.includes('flip');
    if (hasLabel) artEl.innerHTML = drawWithLabelShowing(item);
    labelBox.textContent = labelWord(item.id);
    labelBox.hidden = false;
    labelBtn.disabled = true;
    labelBtn.hidden = true;
    itemEl.classList.add('is-label-read');
    announce(hasLabel ? `The label says ${labelBox.textContent}.` : `${labelBox.textContent}.`);
  }

  function showPrompt(prefix = '') {
    prompt = currentPrompt(flow, walk);
    // Numbered by how many have been asked, never "of N": that would give the route away.
    fillCard({ num: qNum, text: qText, note: qNote, answers: answersEl }, prompt, walk.answers.length + 1, respond);
    wholeLines(qNote, 'Examples');
    announce(`${prefix} ${prompt.text}${prompt.examples ? ` For example: ${prompt.examples}.` : ''}`);
  }

  // Fills a question card's parts for one prompt. onPick: the answer buttons' handler (none for the sizing copy).
  function fillCard({ num, text, note, answers }, p, n, onPick) {
    num.textContent = `Question ${n}`;
    text.textContent = p.text;
    note.textContent = p.examples ? `For example: ${p.examples}` : '';
    note.hidden = !p.examples;
    // A choice's examples also go in the note (round 5): on short screens the option buttons show only their label, and the
    // note (which scrolls) carries the examples. On tall screens the note's list is hidden (CSS).
    if (p.kind === 'choice') {
      note.hidden = false;
      note.replaceChildren(...p.options.filter((o) => o.examples).map((o) => el('span', { class: 'choice-ex' },
        el('b', {}, o.label), `: ${o.examples}`)));
    }
    answers.className = `answers${p.kind === 'choice' ? ' is-choice' : ''}`;
    answers.replaceChildren(...p.options.map((o, i) => el('button', {
      class: 'btn answer', type: 'button', 'data-answer': o.answer,
      'data-guide': onPick ? (p.kind === 'choice' ? targetOf.choice(o.answer) : targetOf.answer(o.answer)) : null,
      tabindex: onPick ? null : '-1',
      onclick: onPick ? () => onPick(o.answer) : null,
    }, p.kind === 'choice' ? el('span', { class: 'answer-key', 'aria-hidden': 'true' }, `${i + 1}`) : null,
    el('span', { class: 'answer-label' }, o.label),
    o.examples ? el('span', { class: 'answer-examples' }, o.examples) : null)));
  }

  // Taller screens (461 px and up): the item tile keeps one size for the whole level (round 13 fixes 3). It is the size the
  // tile shrinks to with the tallest question card the tree can show (and a line of the answer trail), so it never changes
  // from question to question. Measured with a hidden copy of the card; again when the screen's size changes. Short
  // screens keep their fixed 64 px tile (CSS).
  function lockArt() {
    const screen = artEl.closest('.screen');
    screen?.classList.remove('is-art-locked');
    artEl.style.removeProperty('flex');
    artEl.style.removeProperty('height');
    if (!tallScreen?.matches || !artEl.isConnected) return;
    const parts = {
      num: el('p', { class: 'card-kicker' }),
      text: el('h2', { class: 'question-text' }),
      note: el('p', { class: 'question-note' }),
      answers: el('div', { class: 'answers' }),
    };
    const card = el('section', { class: 'question', 'aria-hidden': 'true', inert: true }, parts.num, parts.text, parts.note, parts.answers);
    const prompts = allPrompts(flow);
    const trail = el('ol', { class: 'trail', 'aria-hidden': 'true' },
      el('li', { class: 'is-ok' }, el('span', { class: 'trail-q' }, prompts[0]?.text ?? ''), el('strong', {}, ' No ✓')));
    const kept = [trailEl, qCard, frame.feedback].map((node) => [node, node.hidden]);
    kept.forEach(([node]) => { node.hidden = true; });
    qCard.after(trail, card);
    let h = Infinity;
    for (const p of prompts) {
      fillCard(parts, p, 9, null);
      h = Math.min(h, artEl.getBoundingClientRect().height);
    }
    trail.remove();
    card.remove();
    kept.forEach(([node, was]) => { node.hidden = was; });
    if (Number.isFinite(h) && h > 0) {
      artEl.style.flex = 'none';
      artEl.style.height = `${Math.round(h)}px`;
      // The stage keeps its own height (it no longer stretches to the screen), so the result card sits right under the item card.
      screen?.classList.add('is-art-locked');
    }
  }

  function respond(answer) {
    if (!prompt || walk.done) return;
    const asked = prompt;
    const target = asked.kind === 'choice' ? targetOf.choice(answer) : targetOf.answer(answer);
    if (!guideAllows(target)) return;
    walk = answerWalk(flow, walk, answer);
    const last = walk.answers.at(-1);
    const label = asked.options.find((o) => o.answer === answer)?.label ?? answer;
    const note = last.prep ? prepDoneText(createItemState(walk.item), { liquidTo: flow.prepNode?.liquidTo, scrapsLabel }) : '';
    trailEl.append(el('li', { class: last.ok ? 'is-ok' : 'is-miss' },
      el('span', { class: 'trail-q' }, asked.text),
      el('strong', {}, ` ${label} ${last.ok ? '✓' : '↻'}`),
      note ? el('span', { class: 'trail-note' }, note) : null));
    if (walk.done) finish(asked);
    else showPrompt(note);
    emitGuide('answered', target);
  }

  function finish(lastPrompt) {
    prompt = null;
    const item = walk.item;
    const ms = frame.elapsed();
    const r = {
      ...scoreQuestions(walk),
      ms,
      // Replayed by the server node by node (SPEC.md 14.5).
      answer: { itemId: item.id, ms, walk: walk.answers.map((a) => ({ node: a.node, answer: a.answer })) },
    };
    frame.commit(record(frame.round, r).round);
    const destId = destinationOf(walk);
    frame.emitResult({ itemId: item.id, correct: r.correct, bin: walk.outcome === 'missed' ? null : destId, ms, outcome: r.outcome, missedNode: r.missedNode });

    const bin = binOf(destId);
    const later = walk.laterChapter == null ? null : { chapter: walk.laterChapter, name: data.chapters?.find((c) => c.chapter === walk.laterChapter)?.name };
    const heading = askHeading(walk.outcome, bin?.label ?? destId, later);
    const missed = walk.missed ? missedText(walk.missed, lastPrompt) : '';
    // The reached leaf's note, except for exceptions (that note is about the usual rule);
    // after a miss, the note on the leaf the item should have reached.
    const noteLeaf = walk.outcome === 'missed' ? nodeById(flow, item.exitNode) : walk.outcome === 'exception' ? null : walk.leaf;
    const note = noteLeaf?.note ?? '';

    // The later-chapter, exception and Garbage notes say more than the chip: they go under the reason.
    const explain = ['later-chapter', 'exception', 'gave-up'].includes(walk.outcome) ? heading : '';
    frame.showFeedback({
      correct: r.correct,
      heading,
      short: r.correct ? '✓ Right!' : '↻ Not quite',
      chip: bin ? { id: destId, label: bin.label, color: bin.color } : null,
      reason: item.reason,
      top: [missed ? el('p', { class: 'feedback-extra' }, missed) : null],
      bottom: [explain ? el('p', { class: 'feedback-extra' }, explain) : null],
      tip: note || null,
      speech: `${heading} ${missed} ${item.reason} ${note}`,
    });
    qCard.hidden = true;
  }

  // "Is it empty?" misses say what the item holds; others name the fair answer(s).
  function missedText(m, lastPrompt) {
    if (m.stage === 'empty') return `${missedQuestionText(lastPrompt.text, [m.expected[0] === 'yes' ? 'Yes' : 'No'])} ${emptyFact(createItemState(walk.item))}`;
    const labels = m.expected.map((a) => lastPrompt.options.find((o) => o.answer === a)?.label ?? a);
    return missedQuestionText(lastPrompt.text, labels);
  }

  function stop() {
    document.removeEventListener('keydown', onKey);
    globalThis.removeEventListener?.('resize', relock);
    tallScreen?.removeEventListener?.('change', relock);
    prompt = null;
  }

  return { stop };
}
