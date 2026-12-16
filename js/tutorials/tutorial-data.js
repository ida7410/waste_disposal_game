// Tutorials (SPEC.md 15.4). The intro is short; the teaching is in `walkthrough`: page by page, one item, where only
// the right button works (js/tutorials/learn-walkthrough.js and sort-walkthrough.js). Since rounds 28 and 29 no
// tutorial uses the old coach (`guide` steps, js/guide/coach.js).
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
    // The Which Bin? walkthrough (SPEC 15.4, round 28), not the coach. The right bin is the item's own bin.
    walkthrough: {
      meet: [
        'Look at the item, then pick its bin.',
        'It’s a **banana peel**.',
        'It’s **food scraps**.',
      ],
      lede: 'Next, you’ll pick the bin it goes in.',
      tip: 'Food scraps go in the **Green Bin**. Tap **Green Bin**.',
      // Shown after the item's reason on the result page.
      result: 'Tap **Finish**.',
    },
  },

  'prep-sort': {
    band: 'Bin Day',
    name: 'Bin Day',
    description: 'Get it ready, then sort.',
    rules: [
      'Some items need preparation before sorting.',
      'Use the tools to get the item ready.',
      'Once it is ready, put it in the correct bin.',
    ],
    exampleItemId: 'pop-can',
    exampleIntro: 'Prepare an aluminum pop can, then sort it.',
    // The Bin Day walkthrough (SPEC 15.4, round 29), not the coach. One Get It Ready page per prep step: `action`
    // is applied to the item, `tool` is the button that works. The right bin is the item's own bin.
    walkthrough: {
      meet: [
        'Look at the item, get it ready, then pick its bin.',
        'It’s an **aluminum pop can**.',
        'There’s **still pop** in it.',
      ],
      lede: 'Next, you’ll get it ready, then pick its bin.',
      prep: [
        { action: 'pour', tool: 'empty', tip: 'There’s still pop in it. Tap **Empty**.' },
      ],
      tip: 'It’s empty now. Metal cans go in the **Blue Bin**. Tap **Blue Bin**.',
      // Shown after the item's reason on the result page.
      result: 'Tap **Finish**.',
    },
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
    walkthrough: {
      meet: [
        'It’s a **paper coffee cup**.',
        'There’s **still coffee** in it.',
        'Its label says **nothing special**: not compostable, not biodegradable.',
      ],
      steps: [
        { right: 'no', tip: 'A coffee cup isn’t any of these. Tap **No**.' },
        { right: 'no', tip: 'It held coffee, not alcohol. Tap **No**.' },
        { right: 'no', tip: 'A coffee cup isn’t food, even with coffee in it. Tap **No**.' },
        { right: 'no', tip: 'It looks like paper, but it has a plastic lining inside. Tap **No**.' },
        { right: 'yes', tip: 'A coffee cup is packaging for the coffee. Tap **Yes**.' },
        { right: 'no', tip: 'Look at the cup: there’s still coffee in it. Tap **No**.' },
        { right: 'yes', tip: 'Pour the coffee down the sink first. Tap **Yes**.' },
        { right: 'no', tip: 'Remember: its label says nothing special. Tap **No**.' },
      ],
      // Shown after the item's reason (its own data, so no bin is named here).
      result: 'Tap **Finish**.',
    },
  },
};
