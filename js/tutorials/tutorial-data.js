// Tutorials (SPEC.md 15.4). The intro is short; the teaching is in `guide`: one
// instruction at a time, pointing at the control to use. `targets` are data-guide
// names (js/guide/bus.js); `wait` names the event that completes the step, or is
// { type: 'next' } for a "read this" step (it points at the item or the question and
// says why; the bubble's Next moves on). Back in the bubble shows earlier steps again.
export const TUTORIALS = {
  'quick-sort': {
    band: 'Which Bin?',
    name: 'Which Bin?',
    description: 'Pick the right bin for each item.',
    rules: [
      'Look at the item carefully.',
      'Choose the bin where it belongs.',
      'Read the feedback to understand why.',
    ],
    exampleItemId: 'banana-peel',
    exampleIntro: 'Sort a banana peel.',
    guide: [
      { text: 'Look at the item first. This is a **banana peel**: it’s food scraps.', targets: ['item'], wait: { type: 'next' } },
      { text: 'Food scraps go in the **Green Bin**. Tap **Green Bin**.', targets: ['bin-green'], wait: { type: 'event', event: 'answered' } },
      { text: 'Read why, then tap **{label}**.', short: 'Tap **{label}**.', targets: ['next'], wait: { type: 'event', event: 'next' } },
    ],
  },

  'prep-sort': {
    band: 'Bin Day',
    name: 'Bin Day',
    description: 'Pour it out, put the lid on, then sort.',
    rules: [
      'Some items need preparation before sorting.',
      'Use the tools to get the item ready.',
      'Once it is ready, put it in the correct bin.',
    ],
    exampleItemId: 'water-bottle',
    exampleIntro: 'Prepare a plastic water bottle, then sort it.',
    guide: [
      {
        text: 'Look at the item first. This **plastic bottle** still has water in it, and its cap is off. Let’s get it ready.',
        targets: ['item'],
        wait: { type: 'next' },
      },
      {
        text: 'This bottle still has water in it. Drag it over the **sink**, or tap **Pour out**.',
        targets: ['item', 'sink', 'tool-pour'],
        wait: { type: 'event', event: 'over-sink' },
        showMe: { kind: 'drag', from: 'item', to: 'sink' },
      },
      {
        text: 'Turn the handle around the bottle to pour it out, or tap **Pour out**.',
        targets: ['tilt', 'tool-pour'],
        wait: { type: 'event', event: 'poured' },
        doneIf: { event: 'poured' },
        showMe: { kind: 'arc', from: 'tilt', around: 'bottle' },
      },
      {
        text: 'Drag the **cap** onto the bottle, or tap **Put lid on**.',
        targets: ['cap', 'neck', 'tool-lid'],
        wait: { type: 'event', event: 'lid-on' },
        showMe: { kind: 'drag', from: 'cap', to: 'item' },
      },
      { text: 'Ready: empty, with the lid on. Plastic bottles go in the **Blue Bin**. Drag it there.', targets: ['item', 'bin-blue'], wait: { type: 'event', event: 'binned' } },
      { text: 'Keep lids on plastic bottles. Tap **{label}**.', short: 'Tap **{label}**.', targets: ['next'], wait: { type: 'event', event: 'next' } },
    ],
  },

  'ask-questions': {
    band: 'Learn',
    name: 'Learn the Rules',
    description: 'Learn the questions that sort anything.',
    rules: [
      'Answer the questions about the item.',
      'Follow the path until you reach the bin.',
      'If an item isn’t hazardous or alcohol, you’ll move on. That’s still correct.',
    ],
    exampleItemId: 'coffee-cup',
    exampleIntro: 'Follow the questions to sort a paper coffee cup.',
    // The Learn walkthrough (SPEC 15.4), not the coach. The questions, examples and options come from the
    // real flow; this file holds only the walkthrough's own text. `right` is the only answer that works.
    // `short` (choice steps only) is the short example under each answer.
    walkthrough: {
      meet: [
        'It’s a **paper coffee cup**.',
        'There’s **still coffee** in it.',
        'Its label says **nothing special**: not compostable, not biodegradable.',
      ],
      steps: [
        { right: 'no', tip: 'A coffee cup isn’t any of these. Tap **No**.' },
        { right: 'no', tip: 'It held coffee, not alcohol. Tap **No**.' },
        {
          right: 'packaging',
          short: { organics: 'food scraps', paper: 'newspaper, boxes', packaging: 'cups, bottles, cans', other: 'not listed here' },
          tip: 'It’s paper, but it holds a drink, so it’s **Packaging**, not Paper.',
        },
        { right: 'no', tip: 'Look at the cup: there’s still coffee in it. Tap **No**.' },
        { right: 'yes', tip: 'Pour the coffee down the sink first. Tap **Yes**.' },
        { right: 'no', tip: 'Remember: its label says nothing special. Tap **No**.' },
      ],
      // Shown after the item's reason (its own data, so no bin is named here).
      result: 'Tap **Finish**.',
    },
  },
};
