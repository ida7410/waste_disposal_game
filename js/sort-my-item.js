// Sort My Item (SPEC.md 17.7b): someone holding a real item answers the flowNodes questions one at a time and gets its
// bin. No points, nothing saved. No DOM. Every question, bin and note comes from the tree, so nothing is hard-coded.
// A state is a plain object; every function returns a new one.
import { nodeById, next } from './flow.js';
import { whereGoes } from './where.js';

/** A fresh start at the first question. */
export function startSort(flow) {
  return { at: flow.start, tip: false, history: [] };
}

/**
 * The current question: { text, examples, goodToKnow, options: [{ answer, label }] }, or null at a bin.
 * The emptying (prep) node is one question here: `askQuestion` ("Is it empty, or can you empty it now?"), Yes going on
 * and "No, I Can't Empty It" ending at `cantEmptyTo` (only when the node has one).
 */
export function sortPrompt(flow, s) {
  const node = nodeById(flow, s.at);
  if (!node || node.type === 'leaf') return null;
  if (node.type === 'prep') {
    const options = [{ answer: 'ready', label: 'Yes' }];
    if (node.cantEmptyTo) options.push({ answer: 'cant-empty', label: 'No, I Can’t Empty It' });
    return { text: node.askQuestion ?? node.question, examples: '', goodToKnow: '', options };
  }
  return {
    text: node.question,
    examples: node.examples ?? '',
    goodToKnow: node.goodToKnow ?? '',
    options: node.options.map((o) => ({ answer: o.answer, label: o.label ?? o.answer })),
  };
}

/** Answer the current question. `tip` is true right after Yes to the emptying question (show what to do with what's left). */
export function sortAnswer(flow, s, answer) {
  const node = nodeById(flow, s.at);
  const to = next(flow, s.at, answer);
  if (!node || !to) return s;
  return { at: to, tip: node.type === 'prep' && answer === 'ready', history: [...s.history, { at: s.at, tip: s.tip }] };
}

/** Back one step (the answer before is undone). At the first question nothing changes. */
export function sortBack(s) {
  const last = s.history[s.history.length - 1];
  return last ? { at: last.at, tip: last.tip, history: s.history.slice(0, -1) } : s;
}

/** How many questions have been answered: the next question's number is this + 1. */
export function answeredCount(s) {
  return s.history.length;
}

/**
 * At a bin: { bin, leaf, note, also: [item] } (the bin, its leaf's note, and the game items What Goes Where lists for
 * that leaf); null while there are questions left.
 */
export function sortResult(data, flow, s) {
  const leaf = nodeById(flow, s.at);
  if (leaf?.type !== 'leaf') return null;
  const bin = data.bins.find((b) => b.id === leaf.bin) ?? null;
  const rule = whereGoes(data, flow).flatMap((g) => g.rules).find((r) => r.leaf === leaf.id);
  return { bin, leaf, note: leaf.note ?? '', also: rule?.examples ?? [] };
}
