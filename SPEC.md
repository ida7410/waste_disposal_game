# Sortify — Prototype Spec

A web prototype of a waste-sorting game that teaches Toronto residents how to dispose of items correctly by **acting out the real steps** (pour, scrape, rinse, put the lid on), not just picking a bin. It is planned to be integrated into a partner mobile app later, so it must be mobile-first, self-contained and easy to embed.

> **Using this with a coding agent:** give the agent this file, `AGENTS.md`, and `data/items.json`, then say:
> The prototype is built. For new work, read `AGENTS.md`, then the sections marked as not built yet (15.5, 16, 17.9, 14.10). Stop for review at the end of each milestone.

---

## 1. Problem and goal

People learn sorting rules in quizzes but still sort incorrectly at the real bin. The quiz and the real action are disconnected.

**Goal:** make the in-game actions match the real-world actions, so players practise the habit:
- Notice the item's state (full, dirty, lid off).
- Fix the state if needed (pour, scrape, rinse, lid on).
- Then choose the bin, using a question flow they can reuse on items the game never showed them.

**Success measure (outside the app):** lower contamination in a before/after bin audit during the pilot. In-app, track accuracy per item locally to find what people get wrong.

## 2. Scope

### In scope (prototype)
- Three game modes (section 4), 45 items in 4 levels, shared by Which Bin? and Learn the Rules (`data/items.json`).
- Interactions (section 5): **pour**, **lid**, **remove lid**, **scrape** and **rinse** as gestures. **Tape** and **flip** fall back to one tap with a short animation.
- Toronto rules only.
- Hosted on Vercel: the static game and its small API on one website (section 14.2). Every mode plays fully without a connection.
- Online features (section 14): an anonymous player per device (with an optional group tag from the venue's QR link), server-scored results, **Today's sort** (17.1) with a daily streak kept on the server, **Sortify points** (17.2), leaderboards (17.3) and the sorting book (17.7), through the API and MongoDB Atlas. The game stays fully playable without them.

### Out of scope
- Any ML, camera or image recognition.
- Accounts with login (email, password, social sign-in), and signing in through a partner app. Players are anonymous (section 14.4).
- Any partner branding, logos or names in the UI until approved. Use a neutral theme.
- Collecting personal data. Online features store only a random player ID, an optional group tag, an optional nickname and game answers (section 14.8).
- Test accounts, offline result queues and a local (device-only) streak: removed to keep the prototype simple.
- Redeeming Sortify points, and any partner sign-in that would make redemption possible (17.2, 14.4).

## 3. Users and context
- Toronto residents, likely on a phone, often for under a minute at a time.
- Must work one-handed with touch, and also with mouse and keyboard.
- Target viewport 360–430 px wide (portrait). Must not break on desktop.

## 4. Game modes

The three modes are steps on one learning path. Home lists them in this order, numbered:

| Step | Name shown | Mode id (code, API, stored results) | Its job |
|---|---|---|---|
| 1 | **Step 1: Learn the Rules** | `ask-questions` | Learn the questions that sort anything, one part of the tree at a time |
| 2 | **Step 2: Which Bin?** | `quick-sort` | Test yourself: apply the rules fast |
| 3 | **Step 3: Bin Day** | `prep-sort` | Do it for real: get the item ready, then bin it |

- **Only the names change. Mode ids stay the same** (`ask-questions`, `quick-sort`, `prep-sort`), because they are stored in results, bests, progress and the API.
- Names live in one place in code (the `MODES` list) so they can be changed again without touching logic.
- **All three steps are open from the start.** The order is a suggestion: a player with no progress sees a "Start here" label on Step 1. Nothing is locked between steps or levels (section 17.5).

### 4.1 Step 2: Which Bin? (`quick-sort`, tap a bin)
- One item at a time. Player taps (or clicks, or uses the keyboard on) one of the bins in `bins`. No dragging in this mode (no mode drags since round 21).
- Quick Sort is about choosing the bin only. It does not check or change item state.
- For items with `steps`, the feedback lists the prep in plain words, e.g. "Before binning: pour it out, put the lid on." Checking state is Prep & Sort's job.
- Correct: short positive feedback + the item's `reason`.
- Wrong: show the correct bin and the `reason`. No harsh "Wrong!" copy.

### 4.2 Step 3: Bin Day (`prep-sort`, the main mode)
- The item appears in its `start` state (e.g. bottle with liquid, lid off).
- **Buttons only** (round 21): the item stands alone in the middle of the scene (no sink, no dragging). Under it are three tool buttons in one row (Empty, the lid toggle, Tape Ends; round 22), then the bins. **Read label** is a link under the item's name, in the same place as in Learn the Rules. Every level shows every tool (0.5.0), the lid toggle included, so the buttons don't give the answer away. The player decides which apply.
- The player must perform the item's `steps` (in any reasonable order unless the item says otherwise), then put it in the correct bin.
- **Bins check state, not just item.** Dropping a still-full container in the Blue Bin triggers a splash animation that stains a paper item in the bin, plus an explanation of contamination.
- **Not every item needs prep.** A clean, empty can should go straight in. Doing unnecessary steps costs a little time but is not "wrong".
- **No "Can't empty it now" in Bin Day** (removed in 0.4.0, round 19): the Empty button is right there, so the player empties the item. A full item in the Garbage is the wrong bin (0); a full container in the Blue Bin scores 5 with a splash (one missed step, round 25). Learn the Rules still asks "Can you empty it now?" (4.3), because there it's about real life.

### 4.3 Step 1: Learn the Rules (`ask-questions`, decision flow)
- The player gets an item and walks the flow tree from `flowStart`, one node at a time.
  - `question` nodes: Yes / No buttons, with the node's `examples` under the question ("For example: …"). Every question is Yes / No.
  - `prep` node: "Is it empty?" Yes continues to `ifReady`. No asks `prepQuestion` ("Can you empty it now?"): Yes shows the prep (liquid to the sink, scraps to the `scrapsTo` bin) and continues to `ifReady`; No ends at `cantEmptyTo` with full points (+10, counted as right). Bin Day doesn't offer this (4.2). "Yes" (`expectedPrepAnswer`) is the usual answer, and No is a right answer too. If the node has no `cantEmptyTo`, No is not offered.
    - "Is it empty?" is judged against the item's `start` state: with `liquid` or `food` true, the right answer is No; otherwise Yes. Answering Yes for a full item, or No for an empty one, is a miss at this node (show the item's state, e.g. "It still has coffee in it."). The `prepQuestion` answer is a player choice, so it is never a miss.
- The game stops at a leaf and shows the bin, the leaf's `note` (e.g. the Blue Bin's note about lids) and the item's `reason`.
- **Correct** = the leaf reached is the item's `exitNode`. Every item has one route (0.4.0): the questions are asked in a set order, so a cardboard box is paper, never packaging.
- **Exceptions:** if an item has `exception: true`, the flow's leaf is not its bin. When the player reaches the `exitNode`, show "Good reasoning, but this one is an exception" plus the real bin and `reason`, and count it correct.
- If the player goes wrong, show the first node where their answer left the item's route, and the `reason`.
- Purpose: teach a method that works for unknown items.
- **Levels by difficulty (0.7.0, section 7.2).** Every walk asks every question on the item's route, from the first one to the bin. The repeated questions are part of the challenge.

## 5. Interactions (acceptance criteria)

Bin Day is played with buttons only (round 21, owner's decision): no dragging, no sink, no tilting. Every tool is one tap with a short animation. Messages are short and reused (text.js).

### 5.1 Empty
- One **Empty** button does both pouring out liquid and scraping out food (the data keeps the `pour` and `scrape` actions; Empty runs whichever the item needs).
- Tap: the liquid or food inside the drawing fades out over 0.5 s (instant under reduced motion). State `liquid` / `food` becomes `false`. Message: "Emptied."
- Nothing to empty: nothing happens, no message, counted as a tool use.
- Rinse was removed (round 21): no item needs it.

### 5.2 Lid
- **One lid button that toggles** (round 22): it reads **Lid Off** while the lid is on and **Lid On** while it's off. For an item with no lid (a can, a box) it reads Lid On, and a tap says "No lid to put on." and counts as a tool use.
- Tap **Lid On**: the item pulses and the lid is drawn on. State `lid` becomes `true`. Message: "Lid on."
- The lid can go on a full item (round 21): a button that refused would tell the player the item must be emptied first.
- Plastic bottles and suitable plastic containers keep their lids on.
- **Lid twists (0.5.0).** Which way the lid must end depends on the item, as Circular Materials' Toronto rules say: plastic bottles and cartons with the lid on; glass jars and paper cups with the lid off.
  - **Every lidded item starts with its lid on** (owner's decision, round 20). Emptying is blocked until the lid is off; the choice that counts is whether the lid goes back on.
  - While the lid is on, Empty looks disabled (greyed, `aria-disabled`). In Bin Day levels 1 and 2 a tap says "Remove the lid before emptying." and counts as a tool use, and the next-step line and the Blue Bin's lid note show. In levels 3 and 4 a tap does nothing and is not counted, and the next-step line and lid note are hidden (`LID_HINT_MAX_LEVEL`, js/modes/station.js; it goes by the item's `binDayLevel`).
  - Water bottle and milk carton: lid off, empty, lid back on. Steps `remove-lid, pour, lid`.
  - Coffee cup: lid off, empty, the lid stays off. Steps `remove-lid, pour`. Pasta sauce jar: lid off, empty, the lid stays off.
  - Only the **last** lid step in `steps` sets how the item must end (`pendingSteps`, js/state.js); an earlier one is how to get there. A lid in the wrong state is "Not quite" (0 points).

### 5.3 Lid Off
- Tap **Lid Off**: the item pulses and is drawn without its lid; the lid lies beside the item, on the line it stands on (round 22; only a picture, the button puts it back). State `lid` becomes `false`. Message: "Lid off." No lid on: "No lid to remove."
- The metal lid and empty glass container are both recyclable.

### 5.6 Fallback actions
- `tape` (Tape Ends: "Ends taped." / "Nothing to tape."), `flip` (the Read label link under the name, round 22; since round 27 it shows no message, the tag beside the item shows the label; read a label like "compostable" or a hazard symbol). The `separate` action was removed in 0.3.1 (it only existed for the greasy pizza box, which no longer has it).
- Prototype: one tap + short animation + a sentence explaining the action.

## 6. Scoring and feedback
- **Round 25 (owner's choice): every item is worth 10 at most, and no score is ever below 0.** There is no bonus.
- +10 correct bin with correct state.
- Bin Day, right bin: 10, minus 5 for each step missed and 1 for each wrong tap, never below 0. A missed step includes a
  full/dirty item in the Blue Bin (which also splashes; pour and scrape are one Empty button, so one step), a lid left
  off and battery ends not taped. A wrong tap is a tool tap that did nothing ("Nothing to tape.", "No lid to put on.",
  Empty on an empty item, Empty while the lid is on at levels 1–2). Read label is always free. Changing the state (even
  the wrong way) is not a wrong tap; the missed step shows it.
- +10 for "Can't empty it now" in Learn the Rules (the bin named by the item's `cantEmptyTo` leaf, e.g. Garbage): counted as right, because Toronto says packaging that can't be emptied and rinsed goes in the Garbage. The result title is "✓ That’s OK" on the green card.
- Bin Day's result card shows the score at the start of the line under its title row (round 25b/25c, owner's
  choice): a chip in the card's colour ("+8"), then what cost points ("−2 for 2 wrong taps", "−5 for a missed step").
  "+10" or "+0" stands alone when nothing was lost or the bin was wrong. The title row is unchanged, so it fits narrow
  phones.
- 0 wrong bin, in every mode (round 25; it was −5). In Bin Day the taps don't change it. Speed never counts (no time limit, section 14.5).
- Every result shows the item's one-line `reason`. Feedback copy is short, friendly and never shaming.
- End of a level (Learn the Rules, Which Bin?, Bin Day): the score, the accuracy, and the items missed. Buttons, as in 16.4 (Summaries): a row at the bottom of the result card set by the level's best stars (**Try Again**, or **Next** with ↻ Try Again, or **Finish the Course** on the last level), and under the card **Practice Missed Items** when something was missed, **Back to Levels** (the back arrow is easy to miss) and **Return to Home** (17.5, 17.7).
- Today's sort has its own summary (17.1).

## 7. Levels

Each step gets harder in its own skill (0.5.0): Which Bin? and Learn the Rules by how tricky the bin is (7.1, 7.2; Learn the Rules since 0.7.0), Bin Day by the steps (7.1a).

### 7.1 Which Bin?: four levels
From `items.json` → `level` and `levels[]`. Levels rise in how tricky the bin is ("I thought this was recyclable but it wasn't"), and **every level mixes bins**, so no level can be passed by tapping the same bin each time (no bin is more than about half of a level).

| Level | Name | What makes it harder |
|---|---|---|
| 1 | Basics (13) | Obvious items, including dangerous-looking ones (lithium-ion battery, needle, spray paint), and every kind of bin appears |
| 2 | Everyday mix-ups (13) | Things most people get wrong anywhere (plastic toy, glass vs. jars, chicken bones, batteries, greasy boxes) |
| 3 | Toronto surprises (10) | Local rules that differ from elsewhere (coffee cups, diapers, any light bulb, wipes and hair in the garbage) |
| 4 | Details matter (9) | Look-alikes where one detail changes the bin (clean vs. soiled plate, roll vs. used towel, a "compostable" cup, soft plastic bags) |

### 7.1a Bin Day: four levels by the steps (0.5.0)
From `items.json` → `binDayLevel` and `binDayLevels[]`. Only 10 items need a step, so each level mixes 2 to 4 step items with items that need nothing (already empty or already right; tapping tools on them that do nothing costs 1 a tap, round 25). Items with no `binDayLevel` are not in Bin Day.

| Level | Name | Step items | Nothing needed |
|---|---|---|---|
| 1 | Empty It | pop can, foam container | cereal box, chip bag, toothpaste tube, wine bottle |
| 2 | Lids | pasta sauce jar and coffee cup (lid off, empty, the lid stays off) | grocery bag, flyers, paper towel roll, tissue box |
| 3 | Lid Twists | water bottle and milk carton (lid off, empty, the lid goes back on) | clean paper plate, drinking glass, t-shirt, mask |
| 4 | Check First | AA and lithium-ion batteries (tape), cup with a label and spray paint can (read the label) | phone charger, light bulb, propane, leftover paint |

### 7.2 Learn the Rules: levels by difficulty, one item per group (0.7.0)
Learn the Rules uses the same four levels as Which Bin? (7.1: Basics, Everyday Mix-Ups, Toronto Surprises, Details Matter), with the same items in each (`item.level`). The owner chose this over the old chapters (0.3.0 to 0.6.0), which brought questions in a few at a time.

- **Groups:** within a level, the items that take the same answers (the same `exitNode`) are one group, in data order. They are worked out from the data, not listed.
- **A run plays one item from each group**, picked at random and shuffled, so every type shows up each time, an item that is the only one of its kind always plays, and nothing is dropped. The next play picks other items from the bigger groups.
- With the current data: Basics 13 items in 5 groups, Everyday Mix-Ups 13 in 5, Toronto Surprises 10 in 6, Details Matter 9 in 6. So runs are 5, 5, 6 and 6 items, and the level list shows that run size.
- A saved run (17.4) keeps the items it picked. Practice Missed Items plays the run's missed items, as before.
- Every walk asks the whole route (4.3); there are no chapter stops.

### 7.3 Unlocking and saved progress
- **Nothing is locked** (replaced by section 17.5). Every level and chapter in every step can be played at any time; the game recommends an order instead.
- **When the data's level layout changes** (the `major.minor` part of `version` changes, e.g. 0.2.x → 0.3.0), saved progress on the device is cleared once, because old progress refers to old levels. A patch bump (0.3.0 → 0.3.1, e.g. a reworded reason) keeps progress.

## 8. Data

All game content comes from `data/items.json`. **No disposal rule may be hard-coded in JS.** Changing an answer must only require editing the JSON.

Key fields (see file for full schema):
- `bins[]`: `id`, `label`, `color`.
- `flowStart`: id of the first node.
- `flowNodes[]`: the decision tree. Every node has `id` and `type`:
  - `question`: `question`, optional `examples`, optional `goodToKnow` (a sentence shown under the examples in a closed **Good to Know** toggle on Learn the Rules' question card, 16.4; 0.6.0), `options` = exactly `yes` and `no`, each with `next` (node id).
  - `prep`: `question` ("Is it empty?"), `prepQuestion`, `expectedPrepAnswer`, `liquidTo` (display text only, e.g. "sink" in "Pour it into the sink"; not a bin and not validated), `ifReady` (node id). Optional `cantEmptyTo`: a leaf with `partial: true` where an item ends if the player answers No to "Can you empty it now?" in Learn the Rules; if it's missing, No is not offered. Optional `askQuestion`: Sort My Item's one emptying question (17.7b). Optional `scrapsTo` (bin id): where scraped-out food goes Learn the Rules names it; Bin Day no longer shows scraps going to a bin (round 21).
  - `leaf`: `bin`, optional `rule` (one short line saying what ends here, e.g. "Clean paper and cardboard", shown on What Goes Where, 17.7a; a leaf without one is left off that page), optional `note`, optional `partial: true` (the player-choice "can't empty it now" outcome, worth +10 and counted as right; no item may end there).
  The tree must be a real tree: every node reachable from `flowStart`, reached from exactly one place, no loops.
- `actions[]`: allowed action ids (remove-lid action has been added).
- `version`: `major.minor.patch`. Bump **minor** when items, levels, chapters, routes or scoring change (resets device progress, leaderboards and streaks, sections 7.3, 14.3 and 14.7). Bump **patch** for wording-only fixes.
- `binDayLevels[]` (0.5.0): `{ level, name }`, Bin Day's own levels (7.1a).
- `items[]`: `id`, `name`, `level` (Which Bin?), optional `binDayLevel` (Bin Day; required when `steps` isn't empty), `bin`, `exitNode` (the leaf its correct route ends at), `reason`, `start` (state flags), `steps` (ordered action ids), optional `note`, `exception`, `verified`.

State flags used: `liquid`, `food`, `dirty`, `lid` (`false` means the lid is off, `true` on; which way it must end comes from the last lid step, 5.2), `terminals` (battery exposed). Removed in 0.3.1: the `parts` flag (with the `separate` action) and the item field `altBin` (never read). The validator rejects both with a message saying they were removed.

Optional item fields:
- `exception: true`: the item really breaks the flow's rule, so its `exitNode` leaf's bin differs from its `bin` (e.g. "compostable" coffee pods → Blue Bin, while the flow sends compostable items to Garbage). The `reason` must explain the exception.
- `verified: false`: not yet checked against Waste Wizard; validator warns.

Routes are not stored on items. Code works them out from the tree (`js/flow.js` exports `routeTo(leafId)` returning the node/answer steps from `flowStart`).

### 8.1 Adding items (no write API)
There is deliberately no API for adding or editing items: every new item must be checked against Toronto's rules before players see it, so items only change through a reviewed pull request.

Process:
1. Edit `data/items.json` (GitHub web editor is fine) on a branch.
2. Run `node scripts/validate.mjs`.
3. Open a pull request. The template asks for Waste Wizard results for each new item.
4. A GitHub Action runs the validator on every PR. A teammate reviews and merges. Vercel redeploys the game and the API from `main` automatically, so the server always scores against the same `items.json` the players see.

`scripts/validate.mjs` (rules in `js/validate-core.js`) fails on: unknown bins/actions/levels/state flags; duplicate or badly formatted ids; missing or empty `reason`; a flow that isn't a tree (unknown targets, unreachable nodes, a node reached from two places, loops); questions without exactly Yes/No; a `goodToKnow` that is empty or not text; a `cantEmptyTo` that isn't a partial leaf, or a `scrapsTo` that isn't a bin; an `exitNode` that isn't a leaf, is a partial leaf, or leads to a different bin (unless `exception: true`); `exception: true` on an item the flow already gets right; any `alsoExitNodes` (removed in 0.4.0: an item has one route); steps that don't match the start state (e.g. liquid but no `pour`); and the removed fields (`flow`, `exitStep`, `altBin`, `start.parts`). It also fails on an unknown `binDayLevel`, or `steps` with no `binDayLevel` (0.5.0). It warns on `verified: false`, Which Bin? levels with fewer than 9 items, Bin Day levels with fewer than 5, and items with food or liquid whose route skips the "empty it" node.

### 8.2 Data source is swappable (future API)
All loading goes through one function: `loadGameData(url)` in `js/data.js`.
- Default URL: `data/items.json`.
- Override: if the host sets `window.Sortify = { dataUrl: '<url>' }` before the game loads, use that URL instead (`window.SortRight` works too, section 15.1).
- The response must match the `items.json` schema exactly, and is validated in the browser with the same rules (errors logged to console; invalid items skipped, not crashing the game).
- If the remote URL fails, fall back to the bundled `data/items.json`.

This makes `items.json`'s schema the contract with the partner: later, their backend can serve the same JSON (e.g. per city, or updated without an app release) with no game code changes.

## 9. Technical constraints
- Plain HTML, CSS and JavaScript (ES modules). **No framework, no build step, no npm dependencies at runtime.**
- All data loading goes through `loadGameData(url)` in `js/data.js` (AGENTS.md).
- Graphics: simple inline SVG drawn in code. No copyrighted images, characters or logos.
- Local storage only, under `sortright.*` keys: level progress, the player token, the privacy OK, the run in progress and the sorting book. Wrap every access in try/catch; the game must work if storage is unavailable.
- No network calls besides loading the site's own files and its own `/api` (or an address the host sets, section 14.2). No analytics SDKs.
- Hosting: Vercel, game and API on one website, redeployed from `main`. Relative paths for game files, so a host can still serve the game under a sub-path.
- Respect `prefers-reduced-motion` (replace animations with instant state changes).

## 10. Partner-app readiness
The prototype should drop into a mobile app WebView later with minimal changes:
- Fully self-contained static files, relative paths only.
- Item data can come from the partner's own endpoint via `window.Sortify.dataUrl` (section 8.2).
- The API address can be set by the host via `window.Sortify.apiUrl` (or `null` to switch online features off), and the partner's website added to `ALLOWED_ORIGINS` (section 14.2).
- Theme through CSS custom properties in one place (`css/theme.css`) so the partner can reskin it.
- Safe-area insets respected (`env(safe-area-inset-*)`).
- An optional event hook so the host app can listen to game events without changing game code:
  `window.Sortify?.onEvent?.({ type: 'item_result', itemId, correct, bin, ms })`
  Events: `level_start`, `item_result`, `level_end`. No personal data in events.
- No pop-ups, `alert()` or new windows.

## 11. Accessibility
- No drag interactions (round 21); every action is a button.
- Text contrast ≥ 4.5:1; bins are distinguishable by label and icon, not color alone.
- Minimum touch target 44×44 px.
- Screen-reader labels for items, bins and results (`aria-live="polite"` for feedback).

## 12. Milestones (prototype: done)
The planned deadlines (Nov 29 to Dec 6, 2026) are kept for reference. All four milestones are built. The pilot isn't recorded in this repository. Later work is in 14.10, 15.5, 16 and 17.9.

| # | Planned | Deliverable | Status |
|---|---|---|---|
| 1 | Nov 29 | Project skeleton, `loadGameData` with URL override + fallback + in-browser validation, Quick Sort mode working for all items | done |
| 2 | Dec 2 | Prep & Sort with **pour** and **lid**, contamination splash, scoring | done |
| 3 | Dec 4 | Ask the Questions mode, scrape + rinse (or fallbacks), level unlocks (unlocks replaced by 17.5) | done |
| 4 | Dec 6 | Polish, accessibility pass, mobile testing, deploy (Vercel), pilot | built and deployed; pilot not recorded here |

## 13. Open questions
- Exact deadline and pilot location.
- Does the partner app need a specific WebView API or event format?
- Should rules be re-checked against Toronto's Waste Wizard before the pilot? (Recommended: yes, check every item.)
- Online features: which host for the API once the partner app uses it? (Vercel Hobby is non-commercial only.)

## 14. Online features: streak, players, results

Build these **logic first**. Screens get plain, functional UI now (text, numbers, a simple list); visual design comes later.

### 14.1 Principles
- **Offline first.** Every mode plays exactly the same with the API down, no connection, or storage blocked. Online features add to the game; they never block it.
- **The server decides scores.** The client sends what the player did; the server re-scores it with the same modules the game uses (`js/scoring.js`, `js/state.js`, `js/flow.js`, `data/items.json`). A score sent by the client is never trusted.
- **Minimal data.** A random player ID, an optional group tag from the link, an optional nickname, game answers. No email, real name, location or device fingerprint.
- **One way in.** All network calls go through `js/online.js`, the same way all data loading goes through `js/data.js`.
- **Keep it simple.** One website, one kind of player, one streak. No test accounts, no offline queue.

### 14.2 Architecture
```
Vercel: one website (https://sortify-capstone.vercel.app)
   ├─ the game (static files)
   └─ the API (/api, serverless functions, Node 22): holds MONGODB_URI, never sent to the browser
        ▼
MongoDB Atlas free cluster (database "sortright")
```
- **Hosting:** Vercel serves both the game and the API, so they're the same website and the game needs no API address. It redeploys from `main` on every push. GitHub Pages is not used.
- **Client config:** `js/config.js` exports `API_URL = ''`, meaning "this website". A host page or app can set `window.Sortify.apiUrl` to another address (e.g. a partner WebView), or to `null` to switch online features off.
- **Server env vars:** `MONGODB_URI`, `DB_NAME` (default `sortright`), and optional `ALLOWED_ORIGINS`: only needed for a game served from a different website (e.g. the partner app later). The API's own website never needs listing.
- **Local development:** `node scripts/dev-api.mjs --memory` serves the game and the API together on `http://localhost:8787`, like Vercel, with an in-memory database. `node --env-file=.env scripts/dev-api.mjs` uses the real database.
- **Database client:** create one `MongoClient` per function instance and reuse it across requests (cache it in module scope). The free cluster has a low connection limit.
- **Atlas setup:** one database user with `readWrite` on `sortright` only. Network access must allow the API host's changing IPs (`0.0.0.0/0`), so the password must be long and random.
- **Shared code:** `/api` imports from `../js/` and `../data/`. Only DOM-free modules may be imported (for example state, flow, scoring, round, levels, streak, daily, book, recommend, validate-core, text, group). Never import screens, modes, interactions or anything that touches the DOM.

### 14.3 Daily streak (on the server)
- **Day:** the calendar date in `America/Toronto`, as `YYYY-MM-DD`, via `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' })`, from the **server's** clock. Changing the phone's date does nothing.
- **Counts as playing:** the server accepting Today's sort (17.1). Practice levels no longer count. Accuracy doesn't matter. Existing streaks carry on; they just need Today's sort from now on.
- **Rules** (`recordPlayDay(streak, day)` in `js/streak.js`, pure; the server calls it):
  - same day as `lastDay`: no change
  - the day after `lastDay`: `current + 1`
  - any later day, or no `lastDay`: `current = 1`
  - `best = max(best, current)`
- **Display:** a streak is "alive" if `lastDay` is today or yesterday; otherwise show 0 (don't wait for the next play to reset it).
- **Data version:** the streak belongs to the data's `major.minor` it was kept on (`streakLayout` on the player). After a version change it starts over, as the score boards do (14.7), so the streak and the score always count the same days (`streakOf` in `api/_lib/players.js`).
- **Server only.** Stored on the player document. Home shows it once `GET /api/players/me` answers; Today's sort's summary shows the streak returned with the result (17.1). There is no local streak: with no connection, no streak is shown.

### 14.4 Players
- **One anonymous player per device.** The game opens (typically from a venue's QR code) and shows the privacy note (14.8) as a pop-up over Home, once per visit until OK ("Not now" or Esc plays offline). Once the player taps OK, the client calls `POST /api/players` and shows a second pop-up to pick a nickname (Continue is disabled while the box is empty; Skip leaves it unset). Until OK nothing is sent. The OK is kept in `sortright.privacy.v1`. The server makes a `playerId` (UUID) and a `token` (32 random bytes, base64url), stores only `sha256(token)`, and returns both once. The client keeps `localStorage` key `sortright.player.v1`: `{ playerId, token }`, and authenticated requests send `Authorization: Bearer <token>`. A device that already has a player keeps it.
- **Lost storage = new player.** Accepted for the prototype. Say so in the privacy note.
- **Group tag** (optional): the QR link can carry `?group=venue-a`. Lower case, 1–32 characters `a-z`, `0-9`, `-` (`js/group.js`, shared by game and API); anything else is ignored. It's not a secret: it only says where players came from (a venue, a class). It's sent once, when the player is created, stored on the player and copied onto each of their results. A device keeps its first group.
- **New players per IP:** at most 1000 per hour, so a whole venue sharing one Wi-Fi is never blocked; it only stops bulk creation by a script. Counted by a hash of the IP, never the IP itself.
- **Host sign-in is not part of this project.** This is a prototype of an attachable game; we can't modify or connect to any partner app. Players stay anonymous (above). To keep attaching easy for whoever integrates it later, all auth goes through one module (`api/_lib/auth.js`, 14.9), so a host could add its own sign-in by changing one route. Don't build host sign-in, `hostToken` or `POST /api/session/host`.
- **No passwords, emails or test accounts.**
- **Nickname** (optional, O4): 3–16 characters, letters, digits, space, `_` and `-`, trimmed, no leading/trailing spaces, blocked-words check on the server (case- and spacing-insensitive). Not unique. Players without a nickname are not shown on leaderboards.
- **Default label** in the player's own view: "Player" plus the last 4 hex digits of the ID.

### 14.5 Submitting results
After a full, non-practice level, the client sends the **answers**, not the score:

`POST /api/results` (auth required)
```json
{
  "runId": "uuid made by the client (makes retries safe)",
  "mode": "quick-sort | prep-sort | ask-questions | daily",
  "level": 1,
  "day": "YYYY-MM-DD",
  "dataVersion": "0.3.1",
  "answers": [
    { "itemId": "water-bottle", "ms": 4200,
      "bin": "blue",                                  // quick-sort, prep-sort
      "actions": ["pour", "lid"],                     // prep-sort, in the order done ("gaveUp" is rejected since 0.4.0)
      "noops": 0,                                     // prep-sort: tool presses that did nothing (wrong taps, −1 each; Read label isn't counted)
      "walk": [ { "node": "q-hazard", "answer": "no" } ]  // ask-questions, every answer in order
    }
  ]
}
```
The server:
1. Checks the body (max 32 KB), mode, level, `dataVersion` equal to the server's `items.json` version (otherwise `409 stale_data`). For `daily` (Today's sort, 17.1), `day` must be today's Toronto date (otherwise `409 stale_day`), and the player gets one accepted daily run per day (`409 already_played` for a second).
2. Checks the answers cover **every item of that level exactly once** (carried items still appear once). For `ask-questions`, it is **one item from each group of the level, each group once** (section 7.2): any item of a group counts, and every item scores the same (+10 when right).
3. Re-scores each answer: Quick Sort with `scoreSort`; Prep & Sort by replaying `actions` with `applyAction` from `createItemState`, then `scorePrep` (an action that can't be applied in order makes the run invalid); Ask the Questions by replaying `walk` with `startWalk`/`answerWalk`, then `scoreQuestions`.
4. **No time limit** (owner's decision, 2026-12-03): runs are never rejected for being fast. Each item's `ms` is stored with the result, only to see where people hesitate.
5. **Rate limit:** at most 30 accepted runs per player per hour; otherwise `429`.
6. Stores the run (with the player's `group`, the Toronto `day` and `week`), updates `bests` and, for `daily` only, the streak (14.3) and the Sortify points (17.2). Returns `{ score, accuracy, correct, total, streak, best, points: { awarded, balance }, rank: { score: { week, all }, streak } }`, where each rank is `null` when the player has no place (14.7).
7. Same `runId` again: returns the stored response, doesn't count twice.

**Client:** sends the run without waiting (the summary shows the local result straight away). If the request fails with no connection, a timeout (8 s), a server error or `429`, it retries **in memory** up to twice (after about 1.5 s and 4 s). Then it gives up and the summary says "Couldn't save online." Other `4xx` answers aren't retried. Nothing is stored on the device for later. On success the summary shows the result's lines (score, "+N Sortify points", the rank, 17.1). It never says "Saved online".

### 14.6 Streak on the server
See 14.3: the streak lives only on the server.

### 14.7 Leaderboards (changed by 17.3)
`GET /api/leaderboard?board=score|streaks&period=week|all&limit=20` (auth optional).
- **Score** (`board=score`, called "Score" to people): each player's sum of **Today's sort scores** for the current Toronto week (`period=week`, Monday to Sunday) or for all time (`period=all`). Sortify points are never on a board (17.2).
- **Streaks** (`board=streaks`): each player's current daily streak as it shows today (14.3), then their best. `period` does not apply.
- **Only** players with a nickname are listed, and only players with a place: a score above 0, or a streak above 0. A zero has no rank.
- Ties on score go to whoever got there first (the earlier latest run). Ties on streak go to the longer best, then by name.
- Only runs whose `dataVersion` has the current `major.minor` count, so a level redesign starts the boards fresh. The streak board starts fresh too (14.3), so it counts the same days as the score boards.
- Response: `{ board, period, entries, me }`. Score entries are `{ rank, nickname, score }`; streak entries are `{ rank, nickname, current, best }`. `me` is `{ rank, score }` or `{ rank, current, best }`, or `null` without a valid token. It is filled for a player without a nickname too: where they would sit.
- `limit`: default 20, max 50. Not cached: a run that was just saved, or a nickname that was just added, shows on the board straight away.
- **Summaries** get the player's own places: `rank: { score: { week, all }, streak }`, each `null` when there is no place (14.5, 17.1).
- **Client:** render nicknames with `textContent` only. Never through `dom.js`'s `html` option or `innerHTML`.

### 14.8 Data model and privacy
**Collections**
- `players`: `{ _id: playerId, tokenHash, kind: "anonymous", group: string|null, nickname: string|null, createdAt, lastSeenAt, streak: { current, best, lastDay }, streakLayout }`. Unique index on `tokenHash`.
- `results`: `{ _id, playerId, runId, mode, level, day, dataVersion, score, accuracy, correct, total, items: [{ itemId, outcome, correct, points, ms }], group, week, createdAt, response }`. Unique index `{ playerId, runId }`; index `{ mode, level, week, score: -1 }`. Today's sort (`mode: "daily"`) also gets the `_id` `<playerId>:daily:<day>`, so two runs for the same day can't both count.
- `points`: the Sortify points ledger, `{ _id, playerId, kind, amount, day, createdAt }` (17.2).
- `bests`: `{ _id: "<playerId>:<mode>:<level>", playerId, nickname, mode, level, dataVersion, score, accuracy, achievedAt }`. A run on a newer `major.minor` replaces an older best even if its score is lower. Index `{ mode, level, score: -1, accuracy: -1, achievedAt: 1 }`. When a nickname changes, update it here too.
- `limits`: rate-limit counters, `{ _id: "<key>:<hour>", count, expiresAt }` with a TTL index on `expiresAt`.

**Per-item results** (`results.items`) are what tell us which items people get wrong, and `group` lets us compare venues. That's the project's success measure (section 1), so keep them.

**Privacy**
- In-game note before the first upload: "We save a random player ID, which QR code you came from, if any (like a poster at an event), the nickname you choose (optional), and your answers. No email or real name. Don't use your real name as a nickname."
- `DELETE /api/players/me` deletes the player, their results and bests. Only after the server confirms does the client clear every `sortright.*` key on the device (player, level progress, privacy OK), so a failed delete can be tried again.
- Never log tokens, `Authorization` headers or `MONGODB_URI`.

### 14.9 API reference
All responses are JSON. Errors: `{ "error": { "code": "snake_case", "message": "for developers" } }`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | `{ ok: true, dataVersion }`; checks the DB connection |
| POST | `/api/players` | – | `{ group? }` → create an anonymous player → `{ playerId, token }` |
| GET | `/api/players/me` | yes | `{ playerId, kind, group, nickname, streak, bests, points }` |
| GET | `/api/players/me/book` | yes | **G4.** `{ book: { days, last } }`, the sorting book rebuilt from the player's results (17.7). Called when the book opens and once in the background to catch up; not on every Home visit |
| PATCH | `/api/players/me` | yes | **O4.** `{ nickname }` (or `null` to clear) |
| DELETE | `/api/players/me` | yes | **O4.** Delete everything about this player |
| POST | `/api/results` | yes | Submit a run (14.5) |
| GET | `/api/leaderboard` | optional | **O5.** 14.7 |

- **CORS:** the API's own website is always allowed; other origins only if listed in `ALLOWED_ORIGINS`; handle `OPTIONS` preflight; allow headers `Authorization, Content-Type`.
- **One auth module:** every player ends in the same Bearer token, checked by one server helper (`api/_lib/auth.js`).

### 14.10 Online milestones
| # | Status | Deliverable |
|---|---|---|
| O1 | done | Streak rules in `js/streak.js` (pure). (The local streak on Home was later replaced by the server streak.) |
| O2 | done | `/api` skeleton: config, DB client reuse, CORS, error format, `/api/health`, `POST /api/players` (with group tag), auth helper, `GET /api/players/me`. `js/config.js`, `js/online.js` with timeouts. `scripts/dev-api.mjs`. |
| O3 | done | `POST /api/results` with server re-scoring, rate limits, idempotency, server streak and bests; client retries in memory; summary and Home show the server streak. |
| O4 | done | `PATCH/DELETE /api/players/me`, nickname rules (format shared in `js/nickname.js`, blocked words on the server), privacy note pop-up (nothing sent until OK), then a nickname pop-up with Skip/Continue, plain profile screen: nickname, streak, delete my data with an on-screen confirmation. |
| L1 | done | **Levels redesign (v0.3.0), before O5:** new mode names and Home order (section 4), mixed-difficulty levels (7.1), Learn the Rules chapters with `chapters[]` and its validator rules (7.2, 8), progress reset on `major.minor` change (7.3), API chapter handling (14.5), tests updated for 45 items. |
| O5 | done | `GET /api/leaderboard` with the score and streak boards (14.7, changed by 17.3), ranks on the summary, a plain leaderboard screen. |
| O6 | removed | Host sign-in. Not part of this project (14.4). |
| G1–G4 | done | The daily game: all levels open with recommendations, stars, save and resume, Today's sort, Sortify points, the weekly score board, the sorting book (section 17.9). |
| C1 | done | Cleanup: unused code and data removed (`items.json` 0.3.1), one shared frame for the three modes, the jar lid in its own module, SPEC brought up to date. |
| U1 | done, merged to `main` | The Sortify rename, `js/host.js`, theme tokens and the contrast check (section 15.1, 15.2). |
| U2–U3 | done (merged to `main`) | Guided tutorials, and the UI pass with the Green Bin colour (section 15.4, 15.3, 16.3, 16.4). |
| ui-fixes-2, ui-fixes-3 | done (merged to `main`) | Bin Day scene and Home rows (16.4a, 16.4), navigation, Title Case, the sorting book (16.4b) |
| domain rename | done (`rename-domain`) | The site address is `https://sortify-capstone.vercel.app` |
| E1 | built on `embed-e1` (not merged) | Embed mode and the daily item view (16.5, 16.6). |
| E2 | built on `demo-e2` (from `embed-e1`, not merged) | The demo host page (section 16.7). |
| G5 | not started | The demo reset (sections 17.8, 17.9). |

Each milestone: tests pass with no network and no database (14.11), then stop for review.

### 14.11 Testing the API
- Put request handling in pure functions under `api/_lib/` that take a `db` argument; the files in `api/` only wire HTTP to them.
- Tests use an **in-memory fake** of the few collection methods used (`findOne`, `insertOne`, `updateOne`, `find().sort().limit()`, `aggregate` where needed), so `node --test "tests/*.test.mjs"` needs no database or network.
- Must-have tests: re-scoring matches the client for all three modes on every item; a tampered score is ignored; missing/duplicate items rejected; fast runs accepted (no time limit); same `runId` counted once; streak rules across days, gaps and the Toronto midnight boundary; group tags cleaned; retries stop after two; leaderboard ties and hidden players without nicknames (O5); nickname validation (O4); CORS rejects unknown origins.

## 15. Sortify: rename, UI pass, guided tutorials, theme

Goal: the game should feel like a finished mobile game, be self-explanatory on first use, and look at home next to the partner's app. **No disposal rule, item, route or score changes in this section.** Data stays v0.3.x.

### 15.1 Rename to Sortify
- **Shown to people:** "Sortify" everywhere a name is visible: `<title>`, Home heading, privacy note, tutorial and summary copy, README, SPEC, AGENTS, `package.json` `name`/`description`, `/api/health` (`name: "Sortify"`). Console messages may keep a `Sortify:` prefix.
- **Kept as-is, on purpose** (renaming these would wipe players' progress, tokens and data, or break hosts that already embed the game):
  - `localStorage` keys `sortright.*` (player, progress, privacy, …)
  - database name `sortright` (`DB_NAME` default) and collection names
  - mode ids, item ids, API routes
- **Host config:** read `window.Sortify` first, then fall back to `window.SortRight`, for `dataUrl`, `apiUrl` and `onEvent`. Document `window.Sortify` as the name to use; keep `window.SortRight` working silently. One helper (`js/host.js`, DOM-free) does this lookup; nothing else reads `window.SortRight` directly.
- Add a test that both names work and `window.Sortify` wins when both are set.

### 15.2 Theme: partner-style colours
All colour changes happen in `css/theme.css` only (section 10). The partner's app is green-branded; Sortify should feel like it belongs there **without using the partner's logo, its "P" mark or its name**, and without claiming to be the partner's app (section 2: no partner branding until approved).

Tokens (sampled on 2026-12-09 from screenshots of the partner's parking app; checked for contrast):

| Token | Use | Value | Contrast |
|---|---|---|---|
| `--color-brand` | Header, primary buttons, links, progress fill, outline-button borders | `#006f51` | White on it 6.2:1; on page bg 5.8:1 |
| `--color-brand-dark` | Pressed/hover state of brand buttons | `#00563f` | White on it 8.7:1 |
| `--color-brand-soft` | Chips, selected states, soft backgrounds | `#e0f0ea` | `--color-brand` on it 5.3:1 |
| `--color-on-brand` | Text/icons on brand colours | `#ffffff` | |
| `--color-bg` | Page background | `#f6f7fa` | |
| `--color-sheet` | Bottom sheets, bin tray background | `#f0f2f4` | |
| `--color-muted` | Secondary text | `#5b5d70` | 6.0:1 on page bg. (The app's own grey, `#74748b`, is 4.25:1 and fails for small text, so it is darkened here.) |
| `--color-accent` | **Alias of `--color-brand`** so existing CSS keeps working | | |

Style notes from the same screenshots: primary buttons are solid brand green with white bold text and ~16 px corners; secondary buttons are white with a 2 px brand-green border and brand-green text; bottom actions sit on a rounded sheet with a grab handle.

The partner's Bike Share screens use a different green (`#2c5c27`), which belongs to the bike-share brand. Don't use it.

**Green Bin vs. brand green.** With a green brand, colour must never be the only thing that identifies the Green Bin, and UI chrome must not look like a bin:
- Bin buttons keep their `items.json` colours, icon and label. The Green Bin (`#2A8035`, changed from `#2E8B3A` in U3 for contrast; 16.3) is a different hue from the brand's teal green, and it always shows its leaf icon and label.
- Answer buttons (Yes / No) use a **neutral** style (surface + border), never brand green, so colour never hints at an answer.
- Correct/try-again feedback keeps `--color-good` / `--color-try` plus a ✓ / ↺ symbol and text.

All text and controls must still pass section 11 contrast. Add a small test or script that checks the contrast ratio of each text/background token pair listed above.

### 15.3 UI/UX pass
**Section 16.3 (game style) and 16.4 (sheet layout) win wherever they differ from this section.**

Plain, polished mobile game, not a form. Concrete changes (from a review at 390×844):

**Home:** see section 16.4, the one place the Home screen is described.

**Game screens (all three steps)**
- Top bar: back, title **without truncation** (short titles: "Learn · Basics", "Which Bin? · Basics", "Bin Day · Basics"), and a progress bar "Item 3 of 12" instead of the "1 / 12" chip. Score shown as "Score 120" next to it (never "pts", 17.1).
- The item (picture + name) is the hero: larger picture, centred, name under it. "Read label" stays as a secondary button.
- Feedback card: one heading ("Right!" / "Not quite", or "That’s OK" for "Can't empty it now"), the bin row once, the reason, then the Next button. Don't repeat the bin name twice.

**Bin Day**
- Every control is a labelled button. The hint line under the scene says the **next** thing to do for this item ("Remove the lid.", "Empty the item.", "Put the lid on.", "Tape the ends.", "Read the label.", then "Ready: put it in a bin."), updating as steps complete. Levels 3 and 4 hide it (5.2).

**General**
- One primary button per screen; secondary actions as outline buttons.
- Motion: short transitions between screens and a small celebration on level clear; all disabled under `prefers-reduced-motion`.
- Keep every rule in sections 9–11 (no new dependencies, 44 px targets, keyboard alternatives, no `innerHTML` for player text).

### 15.4 Tutorials
Each step has a short intro ("How to Play": the rules, "Your First Try", **Try the Example**, **Skip Tutorial**), then one example item. The intro's content starts `--space-5` (24 px) under the band, and Skip Tutorial is on screen without scrolling at 375 × 667 and taller.

**Rules for every tutorial**
- **A step opens to its tutorial the first time** (whichever way the player enters: step card, play button, level row), before the level they chose. "How to Play" always replays it. The seen flag (`js/guide/seen.js`, `sortright.tutorials.v1`) is the only thing a first open depends on.
- **Skip** (intro or example) marks the tutorial seen and goes on (to the chosen level, or the level list). Finishing marks it seen too.
- **The band's back arrow always leaves the tutorial** without marking it seen, back to the screen the tutorial was opened from.
- **Nothing scrolls by itself** while the player reads or scrolls, and nothing locks scrolling (16.4, "iPhone Safari").
- **Tutorial Complete** has the band (title = the step's name, back arrow to the screen the tutorial was opened from, 16.4b), then **Choose a Level**, **Replay Tutorial** and **Home**.
- Tutorials never count: no score, no points, no sorting book marks.

**Learn the Rules: a step-by-step walkthrough** (round 11; the approved design is `docs/mockups/learn-tutorial-compact.html`)
- **Pages:** Meet the Item (the cup, in the same item card as every page; three numbered points: what it is, coffee still in it, its label says nothing special; **Start**), then one page per question of the coffee cup's route (8), then the Result (the Blue Bin, **Finish Tutorial**), then Tutorial Complete.
- **Each question page** is a fixed snapshot: the item card (same size on every page, no Read Label), the question card ("Question N", the question, "For example: …", the answers; the same item card, question card and answer buttons as the game, 16.4 "Learn layout rules"), and the explanation card under it with a pointer up to it: the reason in at most two lines, then `‹ Prev`, "N of 9" and `Next ›` (`Finish` on the last page); Prev and Next are both 90 px wide. Skip is at the top right of the band.
- **Only the right answer works.** It glows (gold outline, pulsing; still under reduced motion). The other answers are faded and do nothing, with no wrong sign. Tapping the right answer turns it green with a check for 450 ms, then opens the next page. Next always moves on; Prev opens the page before in its first state (Prev is off on Question 1).
- **"Is it paper or cardboard?":** the cup answers No; the explanation says a paper cup has a plastic lining inside. The next page ("Is it packaging?") answers Yes: a coffee cup is packaging for the coffee.
- **The cup is drawn empty** from the page after "Can you empty it now?".
- **Data:** the questions, examples and options come from the real flow (`js/flow.js`), walking the coffee cup, so they always match the game. `tutorial-data.js` holds only the walkthrough's own text: the meet points, each page's right answer and explanation, and the closing line "Tap Finish". The result's explanation is the item's `reason` from `items.json`, and the bin on the result card comes from the item too, so no bin is named in the copy. The walkthrough is `js/tutorials/learn-walkthrough.js`.
- **Fit:** every page fits without scrolling at 390 × 660 (an iPhone with Safari's bars). Smaller phones may scroll a little; the item is never shrunk to fit.

**Which Bin?: a step-by-step walkthrough** (round 28, owner's choices; like Learn the Rules)
- **Pages:** Meet the Item (the banana peel in Learn's item card, no Read label; three numbered points: "Look at the item, then pick its bin.", "It's a banana peel.", "It's food scraps."; the line "Next, you'll pick the bin it goes in."; **Start**), then Pick the Bin, then the Result (**Finish Tutorial**), then Tutorial Complete. The band reads `Which Bin?: Example`, with Skip at the top right.
- **Pick the Bin:** the item card, the game's five bin buttons, then the explanation card ("Food scraps go in the Green Bin. Tap Green Bin.", `‹ Prev`, "1 of 2", `Next ›`). Only the item's own bin works: it glows (gold outline, pulsing); the others are faded and do nothing. Tapping it turns it green with a check for 450 ms, then the Result opens.
- **The Result:** "It goes in the" and the bin chip, **Finish Tutorial**; the explanation is the item's `reason` and "Tap Finish." ("2 of 2"). No score chip: tutorials never count.
- **Data:** `tutorial-data.js` holds the meet points, the line, the tip and "Tap Finish"; the right bin is the item's `bin` in `items.json`. The walkthrough is `js/tutorials/sort-walkthrough.js`; both walkthroughs share `js/tutorials/walkthrough-frame.js` (band, pages, green answer), and every bin button comes from `js/modes/bin-buttons.js`.

**Bin Day: a step-by-step walkthrough** (round 29, owner's choices; like Which Bin?)
- **Pages:** Meet the Item (the aluminum pop can, with its "Has liquid" chip above it as in the game, no Read label; three numbered points: "Look at the item, get it ready, then pick its bin.", "It's an aluminum pop can.", "There's still pop in it."; the line "Next, you'll get it ready, then pick its bin."; **Start**), then Get It Ready, then Pick the Bin, then the Result, then Tutorial Complete. The band reads `Bin Day: Example`, with Skip at the top right.
- **Get It Ready:** the item card, the game's three tools (Empty, Lid On, Tape Ends), the bins, then the explanation card ("There's still pop in it. Tap Empty.", "1 of 3"). Only Empty works: it glows; the other tools and every bin are faded and do nothing. Tapping it turns it green with a check for 450 ms, then the next page opens.
- **Pick the Bin:** the can is drawn empty and the chip is gone; the tools are faded and only the Blue Bin works ("It's empty now. Metal cans go in the Blue Bin. Tap Blue Bin.", "2 of 3").
- **The Result:** as in Which Bin? ("3 of 3"). No score chip.
- **Data:** `tutorial-data.js` holds the meet points, the line, one `prep` entry per Get It Ready page (`action` applied to the item, `tool` the button that works, its tip), the bin tip and "Tap Finish". The tools are the game's (`toolsForLevel`). Both walkthroughs are `js/tutorials/sort-walkthrough.js`.

**The old coach** (removed in the cleanup, December 2026). It ran the real game mode with one item and showed one instruction at a time in a bubble; since round 29 no tutorial used it, so its code (`js/guide/coach.js`, `bus.js`, `steps.js`, `ghost.js`), its CSS and the modes' `data-guide` targets are gone.

### 15.5 Milestone
| # | Status | Deliverable |
|---|---|---|
| U1 | done, merged to `main` | 15.1 rename + 15.2 theme tokens (sampled colours) + contrast check |
| U2 | done, merged to `main` | 15.4 guided tutorials (coach-mark layer, `data-guide` targets, game events), coffee-cup example |
| U3 | done, merged to `main` | Design pass (sections 16.3 and 16.4) |
| U3 polish | done, merged to `main` | The tile style, Home, Profile, summaries, level rows, sorting book (section 16.4) |
| ui-fixes-2 | done, merged to `main` | 16.4a Bin Day scene (one scene box, item slots, over-sink position, one message line), Home rows and game-screen fixes |
| ui-fixes-3 | done, merged to `main` | 16.4 and 16.4b (Home rows and lead cards, navigation, tutorial once per step, Title Case, sorting book, result card height), `scripts/check-home-layout.mjs` |
| domain rename | done (`rename-domain`) | The address is `https://sortify-capstone.vercel.app` in the docs and the API tests |
| ui-fluid | rounds 1–13 done on `ui-fluid`, not merged (round 11: Learn walkthrough, 15.4; round 13: level list fit, summary buttons in the card, white buttons, recommendation at 2 stars) | Fluid type and spacing, Home fit, the game screens on short and tall phones, iPhone Safari fixes, tutorials (15.4, 16.3 "Spacing", 16.4) |
| E1 | built on `embed-e1` (not merged) | 16.5 embed mode + 16.6 daily item view |
| E2 | built on `demo-e2` (not merged) | 16.7 demo host page with all three entry points (16.2) |

**Leftovers:** none open from U3. The Bin Day tilt handle is fixed (16.4a). Summary at 460 px tall or less shows one missed item (a rule, 16.4).

## 16. Inside a host app: entry points, game style, embed mode, demo

Sortify is meant to be opened **from inside a host app** (the partner's parking app). We can't change that app, so this section defines (a) how Sortify behaves when embedded, (b) the entry points we propose to the partner, and (c) a demo page that shows them working.

### 16.1 Principles
- **Never get in the way of the host's main job.** No entry point appears before or during paying for parking, starting a session or plugging in a charger. Entry points appear only at natural pauses.
- **Always dismissible**, and a dismissal is respected (frequency limits in 16.2).
- **The host owns the container.** Sortify draws its content; the host decides whether it's a sheet, a full screen or a card. Sortify must work at any size from 300×420 up to a full phone screen.
- **No partner logo, "P" mark or partner name** in Sortify or the demo (section 2).

### 16.2 Entry points (proposal to the partner)
| # | Name | When | What the user sees | Opens |
|---|---|---|---|---|
| A | **Item of the day** | Host's home screen, any time | A small card: **the first item of Today's sort** (17.1), three bin buttons, answered in one tap, then the reason and "Keep going: 4 more" | `entry=daily` inline (16.6); "Keep going" → Today's sort at item 2 |
| B | **After you park** | Right **after** a parking session is confirmed started | A small centred card over the dimmed host screen: "You're parked. Got a minute?", streak reminder, **Play Sortify** / **Not now** | Full game, Home |
| C | **While charging** | On the EV charging status screen, while charging | A dark-teal card under the charging status: "24 minutes to fill", the player's next level/chapter, **Play Sortify** | Full game, straight into **Continue** |

**Frequency rules (host-side; the demo implements them):**
- B shows **at most once per day**, never on the user's first session in the host app, and after **two "Not now" in a row** it pauses for 7 days.
- A changes once per day (Toronto date). After it's answered, the card shows the result until the next day; ✕ hides it until the next day.
- C shows on every charging session, but collapses to a one-line link after the user dismisses it once that session.

### 16.3 Game style ("game board")
Chosen direction: chunky, tactile game tiles on the host's light background, with dark teal only in the top band. One memorable thing: the **gold Play button**. Everything else stays calm.

**Type**
- **Baloo 2** (weights 600 and 800) for headings, item names, buttons, numbers, scores. **Bundle the font files** in `assets/fonts/` (it's under the SIL Open Font License; include `OFL.txt`). No font CDN: section 9 still forbids third-party requests.
- System sans (`system-ui`) for body text, reasons and small print, for legibility.

**Colours** (add to `css/theme.css`; contrast checked):
| Token | Value | Use | Contrast |
|---|---|---|---|
| `--color-band` | `#004d39` | Defined in `css/theme.css` but **not used by any rule**. The top band uses `--color-brand` (`#006f51`, white 6.2:1). Kept for reference. | White 9.9:1; `#cfe8de` 7.7:1 |
| `--color-gold` | `#ffd166` | Play button, current-item progress segments, stars | |
| `--color-gold-shadow` | `#c99a2e` | Play button's bottom "3D" edge | |
| `--color-on-gold` | `#4a3200` | Text on gold | 8.3:1 |
| `--color-tile-shadow` | `#cfd5dc` | Bottom edge of white tiles | |

**Bin button colours (a data change, part of U3):** white text must reach 4.5:1 on every bin button, and two don't. In `data/items.json` `bins[]` change **Green Bin `#2E8B3A` → `#2A8035`** (5.0:1) and **Special drop-off `#C77700` → `#A86400`** (4.7:1). Bump `version` by a patch (after 0.3.1; progress and leaderboards are kept, section 7.3). Note the change in VERIFICATION.md (colours only; no rule changed).

**Shapes**
- Tiles: white, 16 px radius, 1.5 px border `#e3e7ec`, and a **flat bottom edge** instead of a soft shadow: `box-shadow: 0 4px 0 var(--color-tile-shadow)`. Pressing a tile moves it down 3 px and shrinks the edge (instant under reduced motion).
- **Green (primary) buttons** (round 13 fixes): 16 px radius and a 4 px flat edge in the band colour (the white buttons' edge size), like Home's green play button in the Practice list (which keeps its 12 px corners and 3 px edge); no movement when pressed, labels unchanged; a disabled one has no edge. Learn's **‹ Prev** is a white button.
- **Bottom space:** the main box's bottom padding is 2 px more than the band's spacing (18, 10 and 6 px in the full, medium and compact bands; on short screens a card's 4 px edge, then 2 px clear); the game screens (Which Bin?, Today's Sort, Bin Day, Learn) have 12 px in every band (round 13 fixes 3: the cards' soft shadow takes about 10 px, so 2 px stays clear).
- **Result card padding** (round 13 fixes 2): the result card's top and bottom padding is 2 px more than before (8 + 2 px), right or try again: the games' answer sheet in every height band, and Learn's card on short screens (Learn's card on taller screens already has 16 px); its sides are unchanged.
- **White buttons** (round 13: plain, outline, Replay, small, and the square ↻ and ⌂ icon buttons): 16 px radius, bold (800) labels, the 2 px brand border and a dark green flat edge `0 4px 0 var(--color-brand-dark)`. Pressed, the button moves down 3 px onto a 1 px edge, with no transition; a disabled one has no edge. Learn's answer buttons are white buttons too (round 14). Green (primary), red, gold and ghost buttons, Bin Day's tools and **Delete My Data** keep their own look.
- Bin buttons: their bin colour, an icon above the label, the same flat bottom edge in a darker shade of the bin colour. Layout: **row 1: three equal tiles; row 2: two tiles, each half the width** (Blue, Green, Garbage / Special drop-off, Return for deposit). Never one row of five.
- Progress inside a level: a **segmented bar**, one segment per item: done = gold, current = white, upcoming = translucent white.
- Stars: 0–3 per level/chapter (≥70% = 1, ≥85% = 2, 100% = 3), stored with progress.

#### Visual rules (ui-fixes-2)
- **Band titles** start at 1.5 rem (Baloo 800) and shrink to a 1.2 rem floor to stay on one line (16.4). Card headings are smaller (lead titles 1.25 rem, summary headings 1.35 rem, card titles 1.15 rem), body text smaller again. Exception: in a tutorial the item name is the largest text (15.4).
- **Step rows:** see 16.4 (Home).
- **Items are the focus:** on Which Bin? and Today's sort the item sits in a white hero tile, about 40% of the space above the bin sheet, centred. Learn the Rules shows the item as a large centred hero; "Read label" is a small text link under the name. Tapping it (round 13 fixes 5) shows a light green pill tag with the label's word ("Compostable", "Flammable" or "Nothing on the label") to the right of the picture; the picture moves left so the two are centred together, while the name (one size), the link and the card's height stay as they were. The link then reads "Hide label" and puts the item back. The name and the link sit 8 px closer than before (the link keeps its 44 px touch target). Bin Day shows the item larger in the scene. After an answer the item stays centred in the space above the result card.
- **Hover never moves a tile or a bin.** Only a real press moves the bin down (`:active`). Hover only darkens a bin's colour slightly, inside `@media (hover: hover)`. The tutorial's target ring does not move with the bin.
- **Resume and Start Over** share the lead card's one action row, 12 px apart: Resume fills the row and Start Over is the ↺ icon alone at its right: a square outline button exactly as tall as Resume (56 px; 48 px on medium Home; 44 px on short screens), 16 px corners like Resume, a 24 px icon, "Start Over" as its label and tooltip, no visible words (ui-fixes-4).
- **Delete my data** is an outline button in the danger colour (border and text), full width at the bottom of Profile. Its confirmation is unchanged.
- **Open:** on Bin Day the sink's rim reaches the scene box's right edge (within 2 px at 390 px wide). The Which Bin? item artwork has padding inside its box, so it draws smaller than the box.

#### Spacing
The spacing and layout rules (ui-layout). They apply to every screen.
- **Fluid type and spacing (ui-fluid):** every spacing token, the gutter and every font size are `clamp(min, fluid, max)` in rem in `css/theme.css` and `css/style.css`. The minimum is the value at 300 px wide; the maximum is 1.15 times that, reached at 448 px. Written in rem, so the user's font size setting still scales them. Extra height never scales text: the height band decides what shows, and extra height goes into capped gaps between sections.
- **Floors (never change):** body text is at least 14 px (`--fs-body-min`), and every tap target is at least 44 px. The audit (Home, the level list and the sorting book at 300, 360, 375, 390 and 1280) found and fixed the step descriptions, the book count line, the level meta lines and the step counts below 14 px, and the step rows' text buttons below 44 px. **Exceptions** (labels, not body text): the "Start Here" chip, the pill numbers ("0 of 12", the points count) and the step badge numbers. Bin Day's compact tools are 36 px tall with a 44 px touch area.
- **Exception to the fluid rule:** the 10 px insets of the step rows and the Sorting Book row are literal values (the owner's choice). They do not scale with the tokens.
- **One left edge.** Every screen's content starts at `--gutter` from the screen's left edge: the band title, the band tagline, the progress bar and "Item N of M", section headings and the outer edge of every tile. The band's padding is `--gutter` on both sides. The back button keeps its 44 px hit area and is offset with a negative margin (`-16 px` left, `-10 px` right) so its chevron, not its box, sits on the gutter; the title then follows the chevron at `--space-2`. The bottom sheet is the exception: it runs to the screen edge, and the bins in it sit on the gutter.
- **Rhythm.** Inside a tile: padding `--space-4` (`--space-3` at 340 px or less). Between related lines in a tile: `--space-1` or `--space-2`. Between tiles in a list: `--space-3`. Between sections (lead card, Practice, sorting book, links): `--space-5`.
- **Icons.** Every icon with a label is a flex row with `align-items: center`. Icons are 16, 20 or 24 px only. The item pictures, the Profile hero coin and the summary's large stars (40 px) are illustrations, not icons. Home's rows and lead card use full line boxes, so no descender is cut (16.4). Other Baloo labels use `text-box: trim-both cap alphabetic` where the browser supports it (Firefox does not yet; its labels can sit 1 to 3 px low. Accepted.). A play triangle is nudged 2 px down (`translate(0, 2px)`), since its visual centre sits above its box centre on the play buttons. The Return for deposit ¢ is a path, not a text glyph.
- **Desktop.** The band touches the top of the page and is as wide as the column; the column is centred.
- **Checking.** `?debug=layout` draws the gutter lines and outlines every icon in a button or pill. Dev aid only: nothing changes without the parameter. The layout was measured with `getBoundingClientRect` at 390×844, 300×420 and 1280×800 (Home, a game screen, a summary, Profile, the sorting book): every left edge is the gutter within 1 px, and every icon's centre is within 1 px of its label's cap centre except the 300 px sorting book row (1.5 px: the title and count share one baseline at that width).
- **Home layout check (dev only):** `scripts/check-home-layout.mjs` (Playwright, a dev dependency; see AGENTS.md) measures Home in both lead-card states at 300, 360, 375, 390 and 1280 px: no overlapping text boxes, nothing outside its card, the lead card's 12 px gap, 56 px action row and equal 16 px padding, Play across the content box, the visible title gap (8 px on step and level rows, 6 px on the Sorting Book row), the 10 px insets, the 14 px badge-to-text gap, the 2 px padding offset, and no sideways scroll; and (round 13) that each step's level list fits without scrolling at 360×640, 375×667, 390×660, 390×844 and 1280×800. `--no-webkit` skips the WebKit (iPhone) checks.

### 16.4 Sheet layout (every screen)
One current rule per topic. (The round-by-round history is in the git log.)

**Band** (`js/band.js`, `--color-brand`, white text)
- **One band, the same height on every screen:** 60 px, or 48 px on screens 460 px tall or less (the same on all of them). It never shrinks, even when the page is taller than the phone (the page scrolls instead). It holds only Back ‹ (a 44 px icon button with a name), the title, and on the right the pills (the streak and points, or the score in a game) or a Skip. Nothing else goes in the band. A description is the first line of the page (muted, 16 px under the band). A game's progress bar and "Item 4 of 12", and the Sorting Book's count and gold bar, sit in a row just under the band on the gutter. Tutorial examples read `Learn: Example`, `Which Bin?: Example`, `Bin Day: Example` and show no counter and no score. The score pill keeps one width, room for "Score 9999" (round 14), so the title is fitted once and keeps its size while the score grows. **✕ close** on the right in embed mode (E1).
- **Title:** one line, never wrapped. It starts at 1.5 rem (fluid) and shrinks to a floor of 1.2 rem until it fits, keeping at least 8 px from the Score pill. If "Step · Level" still doesn't fit, only the step stays in the title and the level moves to the row under the band ("Toronto Surprises · Item 1 of 12"). An ellipsis is only a last-resort safety in the CSS.
- **Points pill:** a button (44 px tap area, name "Sortify points: N, open Profile") that opens Profile with the points card in view and focused. Pills never wrap (checked at a 195 px viewport).

**Home** (measured at 300 × 420, 360 × 640, 375 × 667, 390 × 844 and 1280 × 800; fits without scrolling at all five in both lead-card states, checked by `scripts/check-home-layout.mjs`)
1. **Lead card** (Today's Sort or Done for Today): title, 4 px, description, 12 px, a 56 px action row; 16 px padding on all four sides; both cards the same height. Today's Sort has the brand outline and a gold Play across the content box. Done for Today is a plain tile: the five marks (✓ green, ✗ orange) and Replay (at most 200 px wide; only the ↺ icon, 44 px with its label and a tooltip, when the words don't fit). The count, the marks and the score come from one stored record (one wrong answer = 4 of 5, score 35).
   - **460 px tall or less: one row.** Today's Sort: the title and a compact gold Play (44 px). Done for Today: "Done · 3 of 5 · Next in 22 h" on one line ("Next in" is dropped first if needed, never an ellipsis), and the ↺ Replay icon. Same height, 16 px padding.
2. **Step rows:** the number badge, the title with "n of 4" and (Step 1, new players) the **Start Here** chip, the description line ("Level 1 · Basics"), a 44 px play button. Insets 10 px left and right (literal, not fluid: the owner's choice); 14 px badge to text; content 2 px lower than centre. Title line height 1; description 1.25 with a `calc(−0.125em + 2px)` top margin; an 8 px visible gap from the title's baseline to the description's capitals (round 13; the Sorting Book row keeps 6 px); descenders never clipped; a long description stays on one line with an ellipsis. Start Here: words and flag, or the flag alone, or hidden, by what fits 8 px before the play button; never on its own line. The **recommended step** (the first ready step whose levels are not all at 2 stars, 17.5) has the level list's green border (2 px brand, `0 4px 0` brand-dark edge); its padding is 0.5 px less on each side, so nothing inside moves.
3. **Sorting Book** row: book icon, "Sorting Book" with "n of 45 mastered", a gold bar on the right. Same insets as the step rows.
4. Bottom links: **Leaderboards**, **Profile**.

**Game screens**
- The band, the item (picture, name, one line of state), then the question or prep. Bins sit in a bottom sheet: row 1 three equal tiles, row 2 two half-width tiles; each a full-colour tile with icon and label.
- **Result card** (replaces the bins in that sheet): the heading ("✓ Right!" / "↻ Not Quite", or "✓ That’s OK" on the green card for "Can't empty it now") and the bin chip on one line, the reason, any longer explanation, then one primary button. **Good to know** (Learn the Rules only): a closed toggle with the exit leaf's note, shown only when the leaf has one. A question with `goodToKnow` shows the same closed toggle on its question card, under the examples and above the answers (0.6.0); the card is about one toggle (44 px) taller on that question. Both use `js/tip.js`. The note's box sits right under the toggle's 44 px tap area, with no gap (about 12 px shows under the toggle's text). **Next is always fully in view;** only the reason and notes scroll, in a touch-scrollable box measured after layout and on resize (`js/scroll-fade.js`), whole lines with a fade, reachable by keyboard.
- **Which Bin? and Today's Sort:** over 460 px tall the sheet is at least 256 px; at 460 px or less it is a sticky 160 px sheet, the item takes the space left (at least 64 px), and the page doesn't scroll at 300 × 420. The item never moves when the result appears.
- **Learn the Rules:** the item and question card sit on the gutter, built and sized by the Learn layout rules below. The stage and the item card keep their own height, so the result card takes the question card's place, 12 px under the item card; a long result card can make the page scroll a little; over 460 px tall the answer trail shows only the latest answer, and is hidden under 700 px tall; at 460 px or less the trail is hidden. The question card fits without a page scroll at 300 × 420, 360 × 640, 375 × 667, 390 × 844 and 1280 × 800.
- **Learn layout rules** (round 14): one set of rules for all of Learn, every chapter, every question and the How to Play walkthrough. One module, `js/learn-cards.js`, builds the item card, the question card and the answer buttons; both screens carry the `learn` class, and the CSS is one block, "Learn: one set of rules", at the end of `css/style.css`.
  1. **Item card:** the picture is 17% of the screen's height, at least 64 px and at most 160 px; the name has one size; "Read label" under it.
  2. **Question card:** the same padding, "Question N" line, question size and spacing for every question.
  3. **Answer buttons:** one white button for every answer (16 px corners, bold, dark green edge). Yes / No sit side by side.
  4. **Only the screen's height changes them:** short (460 px or less: a 64 px picture, smaller type, no "Question N", answers 44 px tall) or taller. Never by chapter, level or kind of question.
  5. **No copies:** a new Learn screen uses these parts and this block; never add a rule for one chapter or one question.
- **Bin Day:** the scene rules are in 16.4a. A long reason scrolls inside the result card at 300 × 420 (accepted).
- **Names stay whole:** a bin name never breaks; "Propane Cylinder → Special Drop-Off" may wrap before the bin name; a hyphenated level name stays whole.

**iPhone Safari (the owner tests on an iPhone; these come from real-device bugs)**
- **Never lock scrolling.** No `overflow: hidden` on the app shell, the screens or the result card; no `touch-action: none` or touchmove blocking on an ancestor of a scrolling box. Whatever doesn't fit is reached by scrolling.
- **`100dvh` is for sizing only** (less the safe areas): screens may fill the visible height, but content that doesn't fit still scrolls. `100vh` includes the toolbars.
- **`position: fixed` is drawn against the layout viewport;** never add `visualViewport` offsets to it. Scrolling hides the toolbars, which fires a resize: a resize must never scroll the page.
- Decide taps by element, never by coordinates (15.4).
- Desktop Chrome and WebKit emulation don't show Safari's toolbars: the owner's iPhone check is the final one.

**Summaries**
- One hero tile: the stars (levels only) or the five marks (Today's Sort), the heading, "N of M right · Score S", the points and streak rows, and "Every item in the right bin. Nice!" when nothing was missed. 8 px between the stars, the heading and the score line; equal space above and below. Sortify points only as a coin line.
- **Headings:** 70% or more: "<Level> Cleared". Under 70%: "Not Cleared Yet". Today's Sort: "Done for Today" (Home is primary).
- **Worth another look:** at most three missed items with their reasons (one at 460 px tall or less, with `--space-5` above it).
- **Buttons (round 13):** a level's buttons are one row, the last part of the hero tile (after the points and streak rows). They follow the level's **best** stars, so once it has 2 stars it keeps the second form:
  - 1 star or less: **Try Again** (primary, the whole row).
  - 2 stars or more: **Next: <the next level in order>** (primary) and a ↻ **Try Again** icon button.
  - The step's last level at 2 stars or more: **Finish the Course** (primary, goes Home) and ↻ **Try Again**; no Return to Home.
  - Under the tile (after Worth another look), **Practice Missed Items** (full-width white button), only when something was missed, then **Back to Levels** (full-width white button, on every level summary; the back arrow is easy to miss), then **Return to Home** (full-width green button, round 13 fixes 6) on every summary except Finish the Course; there is no ⌂ button in the tile. No Play Again, no "Review All N in Your Sorting Book" button.
  - A **practice** summary (Practice Missed Items, or Today's Sort played again): **Try Again** in the tile and **Back to Levels** and **Return to Home** under it, nothing else. Today's Sort played again has no level list, so it has no Back to Levels, and "Back to Home" in the band.
  - The ↻ icon button is a white square as tall as the main button (about 52 px at 390 px wide, never under 44 px), with a name for screen readers and a tooltip.
  - Try Again on a practice summary plays the whole level again (Practice Missed Items already repeats the missed items).
- **Today's Sort online lines:** a skeleton of three rows while the run is sent (retries at 1.5 s and 4 s, up to 8 s each); when they give up, one muted line "Couldn't save online." and the rows keep their height; with online play off the skeleton is cleared at once. **Practice runs are never sent,** so a practice summary shows no skeleton at all. The nickname is asked for with the run.

**Level list:** the step's description is the first line of the page. One row structure (badge, name, one meta line, play button). Last comes **How to Play**: a tile like the rows, with a 44 px round badge (play-circle icon on brand-soft), the name in the row title size, "Replay the tutorial · about 1 min" under it, and a › chevron. The whole tile is one button, with the same insets as the rows. The recommended level (17.5) has a 2 px brand border with a brand-dark edge and the solid play button; there is no chip (screen readers hear ", Recommended" after the name). The stars or best % are in the meta line; an 8 px visible gap from the name (round 13). The list fits one screen without scrolling at 360×640 and up (rows have `--space-3` vertical padding and `--space-2` between them on screens 461 to 720 px tall; How to Play sits one screen gap under the levels, with about 34 px below it). At 300×420 it may scroll. The meta line ("Not Played Yet · 12 Items") wraps only between parts, and the dots go when it wraps.

**Sorting Book:** the band shows "n of m mastered" and a gold bar. Each bin has a header (colour square, name, "n of m mastered"). Tiles: three per row, two at 340 px wide or less. Seen: picture, name (two full lines, made smaller if needed, never clipped) and three gold marks; hidden: a dashed tile with "?"; mastered: a gold border; "Try Again" is a row inside the tile. Tapping a seen tile opens its sheet: the bin chip right after the name, the reason; no visible ✕ (tap outside, swipe down over 60 px, or Esc closes it; a visually hidden "Close" button comes first).

**Profile:** the band; the points tile (gold coin, balance, "Sortify points", "–" until it loads); the locked row "Redeem Points: Coming Soon" at body size (may wrap inside its card at 300 px, accepted); Recent points (hidden when empty); the streak row; the nickname row with an inline editor; "What we save" as a closed toggle; **Delete My Data** as a full-width outline button in the danger colour, with its confirmation.

**Leaderboards:** "You're #N" only for a player with a nickname and a place. The two choices (Score / Streaks, This Week / All Time) are radio groups: Tab between groups, arrow keys (and Home / End) within one; focus stays on the chosen option when the board redraws.

### 16.4b Copy case and navigation
- **Title Case** for titles, headings, button and chip labels, and item and bin names: every word capitalised except a, an, the, and, or, for, of, to, in, at, by in the middle; the first and last word always; both halves of a hyphenated word ("Special Drop-Off", "Return for Deposit", "Done for Today", "Put Lid On", "Start Here"). Body text, hints, reasons and feedback sentences stay sentence case. `tests/title-case.test.mjs` checks the strings.
- **Navigation: Back is "up one level", not history.** Each screen has one fixed parent (`js/nav.js`, DOM-free; `tests/nav.test.mjs`), so Back never returns to a finished tutorial, game or summary.

| Screen | Back goes to |
|---|---|
| Home | no Back |
| A level list (any step) | Home |
| How to Play, the example (the walkthrough), Tutorial Complete | the screen the tutorial was opened from (a level list or Home). Once the player leaves the tutorial, its screens are never returned to |
| A level being played, and its summary | that step's level list |
| Today's Sort and its summary | Home |
| Profile, Leaderboards | Home |
| Sorting Book | Home, or, when opened from a summary ("Review …"), that summary. The summary is the current screen again once it is redrawn, so Review, Back, Review, Back needs one Back each time |

### 16.4a Bin Day scene (ui-fixes-2, buttons only since round 21)
The Bin Day workstation (Prep & Sort) is one picture.
- **One scene box.** A 164 x 164 unit square, centred in the station; one unit = the smaller of the station's width / 164
  and (height − 12 px) / 164. There is no sink and no counter (round 21).
- **Order in the card (round 23, owner's choice, like the other modes; round 24 moved the state):** the instruction line
  on top, then the state, the item big in the middle, then the item's name and Read label. The state shows as warm chips
  ("Has liquid", "Lid on"; round 23c) so it's easy to see; none of these lines shrinks or overlaps another.
- **Read label (round 24, as in Learn the Rules):** a tap shows a pill tag with the label's word ("Compostable",
  "Flammable" or "Nothing on the label") 12 px from the item's edge (round 24b); the item moves left so the two are
  centred together, and keeps its size unless the card is too narrow for both. The link then reads "Hide label". Only the first read counts
  (the `flip` step); hiding and showing it again count nothing. The tag is gone on the next item and on the result card.
- **Centred when lines are empty (round 26, owner's choice):** the card and the item keep their size. When the message
  line or the state line is empty, the empty lines still hold their place, and what shows slides by half their height
  so it's centred in the card (no wide gap on top). It slides back when a message or a chip appears.
- **Label tag gap (round 26):** the tag sits 12 px from the item (the bench's auto margins no longer push it to the edge).
- **Item stays still (round 27, owner's choice):** when only one of the message line and the state line is empty, the
  content slides up by half the state line's height whichever one it is, so the item doesn't move when the chip and the
  message swap. With only the chip showing, the content sits about 6 px below the exact centre.
- **Long names (round 24b):** a name on two lines never pushes Read label out of the card; the item shrinks a little
  instead (the scene is at least 72 px tall). The two message lines stay reserved even when empty (owner's choice).
- **The item stands in the middle** of the box, centred both ways, and only moves to make room for the label tag.
- **One item box (round 23).** Every item's longer side (height or width) is `ITEM_BOX` (140) of the 164 units, keeping
  its proportions, so every item reads big. The box is sized from the item's largest state (the union of its drawings),
  so the drawing never changes size during play. Measured bounds live in `js/art/item-bounds.js` (art only).
- **The message,** on top, in the main text colour and semi-bold (round 23). It wraps onto a second line, never cut with "…" (round 23b); two lines' height is always reserved, so nothing moves when
  the text changes. It shows the next step (16.4 Bin Day) or the result of the last tap.
- **Tools:** Empty, the lid toggle (Lid Off / Lid On) and Tape Ends in one row (round 22), hidden on the result card
  (round 24). Read label is a link under the item's name. Focus ring:
  3 px, 2 px offset, as on the bins. Bin buttons: "Special Drop-off", "Return for Deposit" (display strings in items.json).
- **Reduced motion:** the contents disappear at once; no pulse.
- **Compact (460 px tall or less):** tools 36 px visible with a 44 px touch area; bins 6 px apart; item name 17 px.

### 16.5 Embed mode (E1)
`index.html?embed=1` (any other existing parameters still work):
- **Hides page chrome that belongs to a full site** (page header/footer). The sheet layout (16.4) is the whole UI.
- **✕ close** sends `close` to the host (below). It is the last thing in every band (js/band.js), on the gutter, a 44 px icon button named "Close Sortify". Progress, answers and results are saved **before** sending it, so closing never loses work: answers are saved as they're given (17.4), and a finished run still being sent gets up to 2 s before `close` goes. Back ‹ only navigates inside Sortify.
- **Entry parameter** `entry=home|continue|today|daily` (default `home`; an unknown value opens Home): `continue` opens the run left half-way (17.4), else Today's sort while it isn't done, else the next level of the step with the green border on Home (17.5), else Home; `today` opens Today's sort (resumed when started, e.g. on the daily card; Home once it's done); `daily` renders 16.6.
- **Talking to the host**, in this order:
  1. `window.Sortify?.onEvent?.(event)` if the host injected it (native WebView), else
  2. `window.parent.postMessage({ source: 'sortify', ...event }, hostOrigin)` when inside an iframe. `hostOrigin` comes from `window.Sortify.hostOrigin` or the `hostOrigin` URL parameter; if neither is set, use the iframe's `document.referrer` origin. Never `'*'`.
- **Events:** `{ type: 'ready', height }` once loaded (content height in px, for hosts that size the container to fit), `{ type: 'resize', height }` when it changes, `{ type: 'close' }`, `{ type: 'open-full', entry }` (from the daily card's "Play more"), `{ type: 'points', balance }` whenever the game learns the player's Sortify points total (so a host can show it without reading the game's storage), plus the existing `level_start`, `item_result`, `level_end`. No personal data in events (section 10).
- Nothing in embed mode opens new windows or navigates the top-level page. With no host listening (no hook, not in a frame, or no known origin), `open-full` opens that entry in the same page instead.
- Code: `js/embed.js` (the query, the host origin, sending; no DOM), `js/events.js` (every event goes through it). `docs/embed-test.html` is a plain test page (not the E2 demo): the card in a 320×200 frame, the full game in a frame, and a log of the messages.

### 16.6 Daily item view (`entry=daily`, E1)
- **Which item:** the **next unanswered item of Today's sort** (17.1): item 1 at first, so the pick lives in one place. The card plays the whole of Today's sort one item at a time (E2, Ida's pick); items 2 to 5 say "Today's Sort · Item 2 of 5" in place of "Item of the Day".
- **Layout:** "Item of the Day", the item's drawing (56 px) beside its name and "Which bin does it go in?", then the three bins in one row (a long bin name takes two lines). No band. Code: `js/daily-card.js`.
- **Options:** three bin buttons: the correct bin plus two others, picked deterministically from the date and the item so they don't change on reload, in a stable shuffled order, with the right bin moving from item to item (`dailyChoices` in `js/daily.js`).
- **After answering:** ✓ Right! or ↻ Not quite with the correct bin's chip on the item's row, the item's whole `reason` (a long one scrolls a little), and **Next Item** (after item 5, **See Results**).
- **Done:** after the fifth answer the card finishes Today's sort the same way the full game does (the run is sent, so it earns its points and keeps the streak) and shows the five marks, "Done for Today", "3 of 5 right · Score 30 · Next in 2 h", the server's lines (points, streak, rank; no nickname note, since the Profile can't open in the card) and **Play More** → `open-full` with `entry: 'home'`. Opened again later the same day, it shows the marks and that line.
- Each answer counts in the sorting book (17.7) like any Today's sort answer.
- Answers are saved in **today's run** (17.4), the same run as the full game's, so either can carry on from the other. Each sends a `daily_answer` event (`{ itemId, correct, n, of }`) for the host.
- Fits in **320×200** without scrolling.

### 16.7 Demo host page (`demo/index.html`, E2)
A static page in this repo, deployed with the game, used to present the idea. It imitates a **generic parking app**, clearly marked as a demo, with **no partner logo, name or exact screens**: header text "Parking app (demo)", neutral greys, the partner teal allowed only for its buttons.

- Three scenario buttons at the top: **Home**, **Start parking**, **Charging**.
  - **Home:** a few placeholder host buttons ("New session", …) and the **Item of the day** card (16.6) in an iframe (`?embed=1&entry=daily`).
  - **Start parking:** a fake "Start session" button → a fake "Session started" status → after 1 s, entry point **B** (centred card). "Play Sortify" opens the sheet; "Not now" closes it. The 16.2 frequency rules are applied, with a **Reset demo** link that clears them.
  - **Charging:** a fake charging status ("62% · 24 min left") with entry point **C** under it.
- **The sheet:** a bottom sheet over the dimmed host, 88% tall, rounded top, grab handle; contains an iframe of `../index.html?embed=1&entry=…`. Closes on the game's `close` event, on dragging the handle down, and on tapping the dimmed area.
- Listens for `postMessage` only from the game's own origin and only messages with `source: 'sortify'`.
- Plain HTML/CSS/JS like the rest of the project; no dependencies. Works at 390×844.
- As built (December 2026, Ida's picks): after seeing the partner's two apps, the demo follows their layouts and greens, with **no partner logo, name or "P" mark** (the sign says only "Location ID ####", the text says "the app", and the map's parking button is a plain car icon). It is a **mockup page** (Ida's ask): a short header and description, then two fake phone screens side by side, stacked on a narrow screen, each with a few lines on where Sortify shows. Each phone works on its own, with its own game sheet and its own "Got a minute?" card; opening the game in one phone closes it in the other, since the game keeps one saved run at a time (17.1).
  - **Parking:** Map and Menu at the top, the sign drawing and its hint, and a bottom sheet with the **Item of the Day** card (A, ✕ on the host's row above it) over **New Session**, **Enable Gated Parking** and **Enable EV Charging** (NEW). New Session opens an active-session screen and, after 1 s, **"You're parked. Got a minute?"** (B). Enable EV Charging opens a charging screen with its dark Sortify card (C); each visit counts as a new charging session. C asks the player to "pick up where you left off" instead of naming the next level, so the host page doesn't read the game's storage.
  - **Bike:** a drawn map with made-up streets and station pins (`demo/map.js`, no map service), the menu, search and side buttons, and a "Hi there, / Take a ride" sheet with **Scan** and a small **Sortify** row. Scan starts a pretend ride; **End Ride** shows **"Ride done. Got a minute?"** (B).
  - **The small card everywhere (Ida's picks, E2 round 2):** every Play Sortify (after parking, after a ride, while charging, the bike's Sortify row and the points row) opens the **same small card** (16.6) in a sheet sized to the card's `resize` height, at the next unanswered item or the day's result. Only **Play More** on the result opens the full game, in the 88% sheet. The parking home's sign is smaller and higher, with a **Sortify points** row under it that shows the total from the `points` event and opens the small card (points only, nothing to redeem). **Reset Demo Rules** stays on the session screen.
  - The 16.2 rules for B apply to each app on its own (`demo/rules.js`, tested). When B is skipped, a line says why, and **Reset Demo Rules** (on the parking session screen) clears only the demo's own `sortifyDemo.*` keys, never the game's data or the player (the full reset is G5, later).

## 17. A daily game: Today's sort, points, sorting book

The three steps feel like a course: finish them and you're done. Sortify's main loop becomes **one short sort every day**, with **Sortify points** that a partner could one day let people spend (e.g. at mobility hubs), and a **sorting book** that measures real mastery. The three steps stay as **Practice**.

| Scale | "Done" means | Reward |
|---|---|---|
| Today | Today's sort finished | Streak +1, points |
| A level or chapter | Cleared (≥70%) | Stars (1–3), points the first time |
| A step / the course | All its levels cleared | Points, once |
| The whole game | Every item mastered in the sorting book | A full book |

### 17.1 Today's sort
- **5 items, about a minute, the same for everyone** on a given Toronto date, so scores can be compared fairly.
- **Pick** (DOM-free, deterministic, tested): from verified items with no prep steps, seeded by the date: item 1 is the "item of the day" (16.6); items 2–5 follow, with **at least 3 different bins** among the 5 and **at least one Level 3 or 4 item**. The same date always gives the same 5, in the same order.
- **Play:** tap a bin (Which Bin? style), feedback and `reason` after each item, the same per-item score as Which Bin?. A short summary at the end: score, streak, points earned.
- **Once per day counts.** One accepted Today's sort per player per Toronto day, enforced by the database (the daily result's id is `<playerId>:daily:<day>`, so two runs racing for the same day can't both count; the second gets `409 already_played`). After finishing, the Home card reads **"Done for Today"** with the result from this device, for example "3 of 5 right · Score 20 · Next in 2 h", and the countdown to midnight Toronto. 16.4 describes the card: the marks, and Replay. The done card has no Practice button: the step cards below cover practice.
- **Summary:** Today's sort's summary shows its own lines, one each: "Score 50", "+15 Sortify points", "Daily streak: 1 day", "Rank: #2 this week, #4 all time", and, only if the player has no nickname, "Add a nickname to appear on the boards". **Home** is the primary button and "Replay Today’s Items" a secondary link. No "Saved online" line. "Points" always means Sortify points: the score is never called points or "pts". Replays are never sent to the server: no score, no streak, no leaderboard.
- **Results:** sent to `POST /api/results` with `mode: "daily"` and `day: "YYYY-MM-DD"`. The server rebuilds that day's 5 items itself and re-scores. **Today only:** a `day` that isn't today on the server's Toronto clock gets `409 stale_day`, and the game says "That was yesterday's sort. Today's is ready." and discards the run. One accepted daily run per player per day (a second gets `409 already_played`); a retry with the same `runId` returns the stored result.
- **Streak (changes 14.3/14.6):** a day counts for the streak when **Today's sort is finished** that day. Practice levels no longer move the streak.

### 17.2 Sortify points
Separate from **score**: score is the per-item number shown while playing and used for ranking; **Sortify points** are a slowly growing balance that could be spent later. Points are **only ever given by the server**.

**Rules** (all values in `data/rewards.json`, read by the server and shown in the game; nothing hard-coded):
| Key | Event | Points | Limit |
|---|---|---|---|
| `daily` | Today's sort finished | 10 | once per day |
| `dailyPerfect` | Today's sort, 5 of 5 right | 5 | once per day |
| `streak7` | Streak reaches a multiple of 7 (7, 14, 21, …) | 20 | each time it's reached, once a day at most (a rebuilt streak pays again) |
| `streak30` | Streak reaches a multiple of 30 (30, 60, …) | 50 | each time it's reached, once a day at most (a rebuilt streak pays again) |
| `levelFirst` | A level or chapter cleared (≥70%) for the first time | 5 | **once ever** per level/chapter (12 in total) |
| `stepFirst` | Every level/chapter in a step cleared | 15 | **once ever** per step (3) |
| `course` | All three steps cleared | 50 | **once ever** |
| `replay` | Any other full practice run at 70% or more (one that earns none of `levelFirst`, `stepFirst` or `course`) | 1 | 3 per day |
| `dailyCap` | Most points per day from `daily`, `dailyPerfect` and `replay` together | 20 | |

One-time and streak bonuses are outside `dailyCap`. The streak bonuses repeat only as the streak reaches each multiple, which the calendar limits to once a day. With today's values `dailyCap` can't be reached (10 + 5 + 3 replays = 18), so it's a safety net until the values change. Expected: a casual player (Today's sort ~12 days a month) earns about 150 a month; a dedicated player about 640 a month, plus 155 once for the course. The exchange value is the partner's decision.

**Ledger** (new collection `points`): `{ _id: "<playerId>:<key>", playerId, kind, amount, day, createdAt }`. The `_id` is the uniqueness rule, so the same award can never be paid twice even if a request is retried. Keys:
- `daily:<day>`, `dailyPerfect:<day>`, `streak7:<day>`, `streak30:<day>`
- `levelFirst:<mode>:<level>`, `stepFirst:<mode>`, `course`
- `replay:<day>:<1|2|3>`

Not tied to the data version: re-clearing a level after a level redesign doesn't pay again. `levelFirst`, `stepFirst` and `course` are kept across data versions too (a cleared level stays cleared for points).

**Awarding:** inside `POST /api/results`, after re-scoring, the server works out which keys this run earns, inserts them (duplicates are ignored), applies `dailyCap`, and returns `points: { awarded: [{ kind, amount }], balance }`. `GET /api/players/me` returns `points: { balance, today, history }`, where `history` is the last 10 entries (`{ kind, amount, day }`, newest first). `DELETE /api/players/me` also deletes the player's ledger.

**What points are for, in the prototype:** shown in the band pill, on the summary ("+15 Sortify points"), and on Profile with a short history. A **"Redeem at mobility hubs: coming soon"** row explains that spending needs a partner account. **Nothing can be redeemed in this project.** Players are anonymous, so new players could farm one-time bonuses; real redemption must wait for the partner's sign-in (section 14.4).

**Points on the leaderboard:** none. Sortify points are never ranked (ranking a spendable balance invites farming).

### Before points can be redeemed
- **Anonymous players:** a new player per device means one-time bonuses can be farmed on new devices. Real redemption waits for the partner's sign-in (14.4).
- **Atomic day cap:** `dailyCap` is checked against the ledger when an award is inserted. Two runs racing for the same player and day could together go one award over the cap. The fix is an atomic per-player-per-day counter (e.g. a `points_day` document updated with a conditional increment). It is left for later; add it before redemption.

### 17.3 Leaderboards (changes 14.7)
- **Score board:** the board is called "Score" to people (API: `board=score`). It's the sum of each player's **Today's sort scores** for the current Toronto week (Monday–Sunday). Everyone plays the same items, so it's fair, and new players can compete from their first day. Replaces O5's "points = sum of level bests". The all-time score board is the sum of every Today's sort score.
- **Streaks:** unchanged (current streak, then best).
- Only players with a nickname, as before.

### 17.4 Saving and resuming a run
- After **every answer**, the run in progress is saved on the device: `sortright.run.v1` = `{ mode, level | day, dataVersion, itemIds, answers: [{ itemId, ..., ms }], startedAt }`. One run in progress at a time.
- Closing (✕, swipe, host close, tab closed) never loses answers. Home's lead card offers **Resume: Toronto surprises, item 5 of 11**, with **Start Over** as a secondary choice.
- A saved run expires after **24 hours**, or at the end of its Toronto day for Today's sort, or when `dataVersion`'s `major.minor` changes. Expired runs are discarded quietly.
- Only the finished run is sent to the server (as now), with each item's real `ms`, so resuming doesn't affect scoring or the speed checks.

### 17.5 All levels open, with recommendations
- Every level and chapter in every step is playable at any time.
- **Recommended:** in each step, the first level/chapter without 2 stars yet (≥85%, round 13) is that step's recommended level; a level cleared with 1 star stays recommended. It shows on Home in the step's row (16.4: the step row's description line and play button) and in the step's level list with the green border (16.4). On Home, the first ready step that still has a recommended level has the green border too. The ✓ badges and the "n of 4" count still count levels cleared at 70%. There is no separate "Recommended" card on Home, and no stars or "Next:" line on Home.
- **No tips.** The "Builds on …" tip line was removed (round 13). Tapping any level starts it immediately, with no extra confirmation.
- Points for clearing (17.2) still need ≥70%, so skipping ahead doesn't pay more.

### 17.6 Stars
- 0–3 per level/chapter: ≥70% = 1, ≥85% = 2, 100% = 3, best result kept.
- **Earned stars are filled** (solid gold `--color-gold` with a darker `#c99a2e` edge); unearned stars are pale outlines (`#c9cfd6`). Draw them as inline SVG, at least 18 px on level lists and 32 px on the summary. Screen readers hear "2 of 3 stars".

### 17.7 Sorting book
- One entry per item (45 now; new items appear as new hidden entries), grouped by bin. Bins come from `data.bins`.
- **Hidden** until the item has been answered once (on any device). A hidden tile shows only a "?" in its bin's section: no name, picture or reason.
- Shown once seen: picture, name, bin and `reason`, and three marks.
- **Marks:** each item stores the set of Toronto days it was answered **right** on. A mark is added for a new day only, up to **3**. A wrong answer never removes marks. **Mastered** = 3 marks.
- **"Try Again"** shows while the item's latest answer (by time) was wrong. Each copy stores the latest answer as `{ at, correct }`; on merge the newer one is kept, so "Try Again" is right across devices.
- Book progress: "31 of 45 mastered". **The whole game is complete** when every item is mastered.
- Counted from Today's sort and from practice levels (including practice on missed items). Today's sort replays count like practice: real answers, never scored and never sent. Tutorials are never counted.
- **Points:** none. The book doesn't touch Sortify points.
- Stored on the device (`sortright.book.v1`). For players who said yes to saving, the device merges the server's copy from `GET /api/players/me/book`, which is rebuilt from the player's results. Replays and practice on missed items exist only on the device, so the device copy can hold a few marks the server doesn't; the merge is a union, so nothing is lost or counted twice.
- **Delete my data** clears the device book too (it's a `sortright.*` key).
- Opens from Home ("Sorting book") and from the summary: "Review the one you missed" for one missed item, "Review the items you missed" for more. The book opens with those items highlighted.

### 17.7a What Goes Where and each item's route
- **What Goes Where:** a page opened by a **What Goes Where** button at the top of the Sorting Book; Back returns to the book. One section per bin (`data.bins` order, the book's bin heading). Under each bin, one card per leaf of that bin that has a `rule` (SPEC 8), in question order: the `rule`, the leaf's `note` if any, and up to **3** game items that end at that leaf (lowest Which Bin? level first, exceptions left out), listed by name in one line ("For example: …", names in words, not drawings). Shown whether or not the item is seen in the book (a learning page). No points, nothing saved.
- **How You Get There:** on each item's book sheet, under Why: the questions the item is asked from `flowStart` to its `exitNode`, top to bottom, each with Yes and No and the item's answer lit, then the item's bin chip. "Is it empty?" is followed by "Can you empty it now?" Yes for an item that starts full, as Learn the Rules asks. Scrolls up and down only.
- Both come from the tree (`js/where.js`, no DOM); nothing about bins is hard-coded.

### 17.7b Sort My Item
- A tool for a real item in someone's hand, opened from the **Sort My Item** link on Home (beside Leaderboards and Profile); Back returns Home. No points, nothing saved, nothing sent.
- One question at a time from `flowStart`, on Learn's question card ("Question N", the question, its For example note, Good to Know, Yes and No). The emptying (prep) node is **one** question here: its `askQuestion` ("Is it empty, or can you empty it now?"; the node's `question` if missing). **Yes** goes on to `ifReady` and shows a tip above the next question ("First, pour any liquid into the sink and scrape any food into the Green Bin.", from `liquidTo` and `scrapsTo`). **No, I Can't Empty It** ends at `cantEmptyTo` (only offered when the node has one). Learn the Rules keeps its two emptying questions.
- Under the card: **Back One Step** (undoes the last answer) and **Start Over**, both off at the first question.
- At a leaf: "It Goes In", the bin chip, the leaf's `note` if any, and "Also here:" with the game items What Goes Where lists for that leaf (up to 3, by name).
- Logic in `js/sort-my-item.js` (no DOM), screen in `js/sort-my-item-screen.js`.

### 17.8 Demo reset
- The demo page (16.7) gets a **Reset demo** button: after an on-screen "Reset everything?" confirmation, it calls `DELETE /api/players/me` for the demo device's player (if any), then clears every `sortright.*` key and the demo's own entry-point frequency keys. Next open shows the first-time privacy note, no streak, no points, all levels open.

### 17.9 Milestones
Done before U3 (design pass), since they changed Home and the daily entry point.
| # | Status | Deliverable |
|---|---|---|
| G1 | done | 17.5 all levels open + recommendations, 17.6 filled stars, 17.4 save and resume |
| G2 | done | 17.1 Today's sort (pick, play, `mode: "daily"` on the server, streak rule change), 17.3 weekly board |
| G3 | done | 17.2 points: `data/rewards.json` (+ validator rules), ledger, awarding in results, balance on Home/summary/Profile |
| G4 | done | 17.7 sorting book |
| G5 | not started | 17.8 demo reset (with E2) |

Each: tests pass with no network and no database (14.11), including: the same date gives the same Today's sort; a second daily run the same day is rejected; each award key is paid once even when the request is retried; `dailyCap` holds; replay points stop at 3; the course bonus is paid once; resuming after a reload keeps answers and timings. Then stop for review.
