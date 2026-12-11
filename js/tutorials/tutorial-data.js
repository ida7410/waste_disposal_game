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
    guide: [
      { text: 'Look at the item first: a **paper coffee cup**. Each question asks about it. Answer from what you see.', targets: ['item'], wait: { type: 'next' } },
      { text: 'Is it a battery, electronic or hazardous? A coffee cup is none of these.', targets: ['question'], wait: { type: 'next' } },
      { text: 'So the answer is **No**. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      { text: 'Is it a container for alcohol? No, it held coffee.', targets: ['question'], wait: { type: 'next' } },
      { text: 'So the answer is **No**. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      { text: 'What is it mostly? A cup is made to hold a drink, so it’s packaging.', targets: ['question'], wait: { type: 'next' } },
      { text: 'Tap **Packaging**.', targets: ['choice-packaging'], wait: { type: 'event', event: 'answered' } },
      { text: 'Is it empty? Look at the cup: there’s still coffee in it.', targets: ['item', 'question'], wait: { type: 'next' } },
      { text: 'So the answer is **No**. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      { text: 'Can you empty it now? Yes: pour the coffee out first.', targets: ['question'], wait: { type: 'next' } },
      { text: 'Tap **Yes**.', targets: ['answer-yes'], wait: { type: 'event', event: 'answered' } },
      { text: 'Is it labelled compostable? This cup’s label doesn’t say so.', targets: ['item', 'question'], wait: { type: 'next' } },
      { text: 'So the answer is **No**. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      {
        text: 'Paper coffee cups go in the Blue Bin in Toronto. In the real game, earlier chapters stop sooner; you’ll meet these questions one chapter at a time. Tap **{label}**.',
        short: 'Tap **{label}**.',
        targets: ['next'],
        wait: { type: 'event', event: 'next' },
      },
    ],
  },
};
