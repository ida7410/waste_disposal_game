## What changed

<!-- One or two sentences. Which items, which rules, which screens. -->

## Item changes (fill in when `data/items.json` changes)

For **each new or changed item** (`id`):

- [ ] **Checked in Toronto's Waste Wizard** (the bin and the reason match what it says).
- [ ] **Walked through `flowNodes`** from `flowStart` to set `exitNode`: the leaf this item's answers reach, ending in its `bin`.
- [ ] **`alsoExitNodes` only for a second route to the same bin** (e.g. a cereal box as paper or as packaging). Every entry must end in the item's `bin`.
- [ ] **`exception: true` only when the flow's rule really doesn't fit the item.** The `reason` then explains the exception in plain words.
- [ ] **`verified: false`** if it isn't checked yet. Unverified items stay out of the Waste Wizard results below until checked.
- [ ] **One-line `reason`** that says why, in friendly words (never shaming).
- [ ] **`start` and `steps`** match the item's real state (e.g. liquid needs `pour`).
- [ ] **`node scripts/validate.mjs` passes** locally with no errors.

- [ ] **Leaf `rule` lines** (What Goes Where) still say what ends at each leaf, if `flowNodes` changed.

If the schema changed (a field added, removed or renamed): `js/validate-core.js`, SPEC.md section 8 and this template are updated in the same PR.

## Version

- [ ] `version` in `data/items.json` is bumped: **minor** if items, levels, chapters, routes or scoring changed (resets progress and leaderboards, SPEC 7.3 and 14.7); **patch** for wording-only fixes.

## Waste Wizard results

<!-- One row per new or changed item. Paste the Waste Wizard result you checked. -->

| Item `id` | Waste Wizard says | Our `bin` | Checked on (date) |
|---|---|---|---|
| | | | |

## Checks

- [ ] `node --test "tests/*.test.mjs"` passes.
- [ ] `node scripts/validate.mjs` passes.
- [ ] For game changes: played at 390×844 and at desktop width, browser console has no errors.
