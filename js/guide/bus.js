// The guide's event bus (SPEC.md 15.4). Game code reports what the player did and
// which control did it (its data-guide target); the coach listens. The coach can
// also close a gate: while a guided step is open, only its targets may act.
// The tutorial layer never reaches into game internals. No DOM.

// Events the game emits (each one carries the target that caused it).
export const GUIDE_EVENTS = ['answered', 'over-sink', 'poured', 'lid-on', 'binned', 'next'];

// data-guide names. The modes put these on their controls; tutorial-data.js uses them.
export const targetOf = {
  bin: (id) => `bin-${id}`,
  answer: (answer) => `answer-${answer}`,
  choice: (answer) => `choice-${answer}`,
  tool: (action) => `tool-${action}`,
};

const listeners = new Set();
let gate = null;

/** Tells the coach that `type` happened because of control `target`. */
export function emitGuide(type, target = null) {
  for (const fn of [...listeners]) {
    try {
      fn({ type, target });
    } catch (e) {
      console.warn('Sortify: guide listener threw an error.', e);
    }
  }
}

/** Subscribes to guide events. Returns the unsubscribe function. */
export function onGuide(fn) {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** Sets (or, with null, clears) the gate: a function that says whether a target may act. */
export function setGate(fn) {
  gate = fn;
}

/** Whether the player may act on `target` right now. Always true outside a guided step. */
export function guideAllows(target) {
  return gate ? Boolean(gate(target)) : true;
}
