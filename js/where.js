// What Goes Where and one item's route (SPEC.md 17.7a). No DOM.
// Both read the flowNodes tree only: the bins page lists each leaf's `rule` under its bin, and an item's route is the
// list of questions its answers take from flowStart to its exitNode. Nothing about bins is hard-coded here.
import { createFlow, nodeById, routeTo } from './flow.js';
import { createItemState, needsEmptying } from './state.js';

export const EXAMPLES_PER_RULE = 3;

/**
 * The bins page: [{ bin, rules: [{ leaf, rule, note, examples: [item] }] }], bins in data order, each bin's rules in
 * question order (the order the tree reaches its leaves). A leaf with no `rule` is left out. Examples are up to
 * EXAMPLES_PER_RULE items that end at the leaf, the easiest (lowest Which Bin? level) first.
 */
export function whereGoes(data, flow = createFlow(data)) {
  const leaves = [...flow.routes.keys()]
    .map((id) => nodeById(flow, id))
    .filter((n) => n?.type === 'leaf' && typeof n.rule === 'string' && n.rule.trim())
    .sort((a, b) => routeOrder(flow, a.id, b.id));
  return data.bins
    .map((bin) => ({
      bin,
      rules: leaves.filter((leaf) => leaf.bin === bin.id).map((leaf) => ({
        leaf: leaf.id,
        rule: leaf.rule,
        note: leaf.note ?? '',
        examples: data.items
          .filter((it) => it.exitNode === leaf.id && it.exception !== true)
          .map((it, i) => ({ it, i }))
          .sort((a, b) => (a.it.level ?? 0) - (b.it.level ?? 0) || a.i - b.i)
          .slice(0, EXAMPLES_PER_RULE)
          .map(({ it }) => it),
      })),
    }))
    .filter((group) => group.rules.length > 0);
}

// Question order: compare the two routes step by step; at the first node they part, Yes comes before No (and
// "ready" before "cant-empty"), so the list reads in the same order as the questions.
const ANSWER_ORDER = ['yes', 'ready', 'no', 'cant-empty'];
function routeOrder(flow, a, b) {
  const ra = routeTo(flow, a) ?? [];
  const rb = routeTo(flow, b) ?? [];
  for (let i = 0; i < Math.min(ra.length, rb.length); i++) {
    if (ra[i].answer !== rb[i].answer) return ANSWER_ORDER.indexOf(ra[i].answer) - ANSWER_ORDER.indexOf(rb[i].answer);
  }
  return ra.length - rb.length;
}

/**
 * One item's route as lines to show: [{ question, answer: 'yes' | 'no' }], from the first question to the item's
 * exitNode. The prep node ("Is it empty?") gives one line for an item that starts empty, and two ("No", then
 * "Can you empty it now?" "Yes") for one that starts full, as Learn the Rules asks them. [] if there is no route.
 */
export function routeLines(flow, item) {
  const route = routeTo(flow, item.exitNode) ?? [];
  const lines = [];
  for (const step of route) {
    const node = nodeById(flow, step.node);
    if (node?.type === 'prep') {
      if (step.answer === 'cant-empty') {
        lines.push({ question: node.question, answer: 'no' }, { question: node.prepQuestion, answer: 'no' });
      } else if (needsEmptying(createItemState(item))) {
        lines.push({ question: node.question, answer: 'no' }, { question: node.prepQuestion, answer: 'yes' });
      } else {
        lines.push({ question: node.question, answer: 'yes' });
      }
    } else if (node) {
      lines.push({ question: node.question, answer: step.answer });
    }
  }
  return lines;
}
