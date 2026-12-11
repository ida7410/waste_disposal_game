// Guided tutorial steps (SPEC.md 15.4). Pure: no DOM.
// A step: { text, targets: [data-guide names], wait }, where wait is
//   { type: 'event', event } (done by that event from one of the targets), or
//   { type: 'timer', ms } (done after a pause), or
//   { type: 'next' } (a "read this" step: it points at something and the bubble's Next moves on). `doneIf` (optional) skips the
//   step when an earlier event already did it, e.g. a pour made with a button
//   before the "tilt" step.
import { GUIDE_EVENTS } from './bus.js';

/**
 * How an event judges a step: 'done' (the wait is met by one of its targets),
 * 'wrong' (the right event, from a control that isn't a target), or 'ignore'.
 */
export function judge(step, ev) {
  if (step.wait.type !== 'event') return 'ignore';
  if (ev.type !== step.wait.event) return 'ignore';
  return step.targets.includes(ev.target) ? 'done' : 'wrong';
}

/** True when an event earlier in the guide already did this step's job. */
export function alreadyDone(step, history) {
  if (!step.doneIf) return false;
  return history.some((e) => e.type === step.doneIf.event
    && (!step.doneIf.targets || step.doneIf.targets.includes(e.target)));
}

/** The first step at or after `from` that isn't already done. Returns steps.length when none is left. */
export function firstOpen(steps, from, history) {
  let i = from;
  while (i < steps.length && alreadyDone(steps[i], history)) i += 1;
  return i;
}

/** A "read this" step: it points at something (the item, the question) and the bubble's Next moves on. */
export function isInfo(step) {
  return step?.wait?.type === 'next';
}

/** The gate for an open step: only its targets may act. A timer step lets nothing act. */
export function gateFor(step) {
  return (target) => step.wait.type === 'event' && step.targets.includes(target);
}

/**
 * Fills {label} in a step's text with the control's own label, so the copy names the
 * real button (e.g. "Finish tutorial") and can't drift from it.
 */
export function fillLabel(text, label) {
  return text.replace(/\{label\}/g, label);
}

/** Checks a guide's data: every wait names a real event, and targets are strings. */
export function checkSteps(steps) {
  const errors = [];
  steps.forEach((s, i) => {
    if (typeof s.text !== 'string' || !s.text.trim()) errors.push(`step ${i + 1}: no text`);
    if (!Array.isArray(s.targets)) errors.push(`step ${i + 1}: targets must be an array`);
    if (s.wait?.type === 'event' && !GUIDE_EVENTS.includes(s.wait.event)) errors.push(`step ${i + 1}: unknown event "${s.wait.event}"`);
    else if (s.wait?.type === 'timer') { if (!(s.wait.ms > 0)) errors.push(`step ${i + 1}: timer needs ms`); }
    else if (s.wait?.type !== 'event' && s.wait?.type !== 'next') errors.push(`step ${i + 1}: wait must be an event, a timer or next`);
  });
  return errors;
}
