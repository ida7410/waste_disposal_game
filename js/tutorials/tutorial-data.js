// Tutorials (SPEC.md 15.4). The intro is short; the teaching is in `guide`: one
// instruction at a time, pointing at the control to use. `targets` are data-guide
// names (js/guide/bus.js); `wait` names the event that completes the step.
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
    exampleIntro: 'Let’s try sorting a banana peel.',
    guide: [
      { text: 'Look at the item.', targets: [], wait: { type: 'timer', ms: 2000 } },
      { text: 'Food scraps go in the Green Bin. Tap **Green Bin**.', targets: ['bin-green'], wait: { type: 'event', event: 'answered' } },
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
    exampleIntro: 'Let’s prepare a plastic water bottle.',
    guide: [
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
        text: 'Drag the **cap** onto the bottle, or tap **Lid on**.',
        targets: ['cap', 'neck', 'tool-lid'],
        wait: { type: 'event', event: 'lid-on' },
        showMe: { kind: 'drag', from: 'cap', to: 'item' },
      },
      { text: 'Ready! Drag it into the **Blue Bin**.', targets: ['item', 'bin-blue'], wait: { type: 'event', event: 'binned' } },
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
    exampleIntro: 'Let’s follow the questions to sort a paper coffee cup.',
    guide: [
      { text: 'It’s not a battery, electronic or hazardous. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      { text: 'Not an alcohol container. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      { text: 'A cup is packaging. Tap **Packaging**.', targets: ['choice-packaging'], wait: { type: 'event', event: 'answered' } },
      { text: 'There’s still coffee in it. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      { text: 'Pour it out first. Tap **Yes**.', targets: ['answer-yes'], wait: { type: 'event', event: 'answered' } },
      { text: 'This one isn’t labelled compostable. Tap **No**.', targets: ['answer-no'], wait: { type: 'event', event: 'answered' } },
      {
        text: 'Paper coffee cups go in the Blue Bin in Toronto. In the real game, earlier chapters stop sooner; you’ll meet these questions one chapter at a time. Tap **{label}**.',
        short: 'Tap **{label}**.',
        targets: ['next'],
        wait: { type: 'event', event: 'next' },
      },
    ],
  },
};
