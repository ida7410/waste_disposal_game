// Item state model (SPEC.md 8): liquid, food, dirty, lid, terminals.
// No DOM. Every function returns a new state; nothing is mutated.
// Interactions never touch state: they call back, and the mode calls applyAction().

// Leftovers that contaminate recycling (SPEC.md 6: "full/dirty item").
const CONTAMINANT_FLAGS = ['liquid', 'food', 'dirty'];

// What each action needs, what it changes, and how to tell it's done.
// `flip` (read the label) has no start flag, so it sets an internal `labelRead`.
const ACTIONS = {
  pour: { applies: (s) => s.liquid === true, apply: (s) => ({ ...s, liquid: false }), done: (s) => s.liquid !== true },
  scrape: { applies: (s) => s.food === true, apply: (s) => ({ ...s, food: false }), done: (s) => s.food !== true },
  rinse: { applies: (s) => s.dirty === true, apply: (s) => ({ ...s, dirty: false }), done: (s) => s.dirty !== true },
  lid: { applies: (s) => s.lid === false, apply: (s) => ({ ...s, lid: true }), done: (s) => s.lid !== false },
  'remove-lid': { applies: (s) => s.lid === true, apply: (s) => ({ ...s, lid: false }), done: (s) => s.lid !== true },
  tape: { applies: (s) => s.terminals === true, apply: (s) => ({ ...s, terminals: false }), done: (s) => s.terminals !== true },
  flip: { applies: (s) => s.labelRead !== true, apply: (s) => ({ ...s, labelRead: true }), done: (s) => s.labelRead === true },
};

export function createItemState(item) {
  return { ...item.start };
}

/** Why an action can't happen yet: 'empty-first' (lid on a full container), 'remove-lid-first' (emptying with the lid on), or null. */
export function blockedReason(state, action) {
    if (action === 'lid' && state.lid === false && needsEmptying(state)) {
        return 'empty-first';
    }

    // A lid on blocks emptying: pour or scrape (lid twist, 0.5.0).
    if ((action === 'scrape' || action === 'pour') && state.lid === true) {
        return 'remove-lid-first';
    }

    return null;
}


export function canApply(state, action) {
  return (ACTIONS[action]?.applies(state) ?? false) && !blockedReason(state, action);
}

/** Returns { state, changed }. An action that doesn't apply leaves state as is. */
export function applyAction(state, action) {
  if (!canApply(state, action)) return { state, changed: false };
  return { state: ACTIONS[action].apply(state), changed: true };
}

const LID_STEPS = new Set(['lid', 'remove-lid']);

/**
 * The item's required steps (from data) that are not done yet, in order.
 * Of the lid steps only the last one counts: "remove-lid, pour, lid" means the lid comes off to empty it and ends on
 * (lid twist, 0.5.0); the first is how to get there, not a state the item must end in.
 */
export function pendingSteps(item, state) {
  const steps = item.steps ?? [];
  const lastLid = steps.findLastIndex((s) => LID_STEPS.has(s));
  return steps.filter((s, i) => !(LID_STEPS.has(s) && i !== lastLid) && !(ACTIONS[s]?.done(state) ?? true));
}

export function contaminants(state) {
  return CONTAMINANT_FLAGS.filter((f) => state[f] === true);
}

/** Items with liquid or food: Learn the Rules asks "Can you empty it now?" (SPEC.md 4.3). */
export function needsEmptying(state) {
  return state.liquid === true || state.food === true;
}
