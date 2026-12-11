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
- Three game modes (section 4), 45 items in 4 levels, and the Learn the Rules chapters (`data/items.json`).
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
- One item at a time. Player taps (or clicks, or uses the keyboard on) one of the bins in `bins`. No dragging in this mode; drag gestures belong to Prep & Sort.
- Quick Sort is about choosing the bin only. It does not check or change item state.
- For items with `steps`, the feedback lists the prep in plain words, e.g. "Before binning: pour it out, put the lid on." Checking state is Prep & Sort's job.
- Correct: short positive feedback + the item's `reason`.
- Wrong: show the correct bin and the `reason`. No harsh "Wrong!" copy.

### 4.2 Step 3: Bin Day (`prep-sort`, the main mode)
- The item appears in its `start` state (e.g. bottle with liquid, lid off).
- A small "workstation" shows the tools needed for this level: sink/tap, Green Bin for scraps, and the bins.
- The player must perform the item's `steps` (in any reasonable order unless the item says otherwise), then put it in the correct bin.
- **Bins check state, not just item.** Dropping a still-full container in the Blue Bin triggers a splash animation that stains a paper item in the bin, plus an explanation of contamination.
- **Not every item needs prep.** A clean, empty can should go straight in. Doing unnecessary steps costs a little time but is not "wrong".
- **"Can't empty it now" button** for items with liquid or food: choices are "Carry it" (item moves to an inventory slot and comes back 2 items later) or "Put it in <bin>" (partial points; the bin is the one the item's `cantEmptyTo` leaf names, e.g. Garbage). Blue Bin while full = no points for that item (and a splash).

### 4.3 Step 1: Learn the Rules (`ask-questions`, decision flow)
- The player gets an item and walks the flow tree from `flowStart`, one node at a time.
  - `question` nodes: Yes / No buttons.
  - `choice` node ("What is it mostly?"): one button per option (four), each showing its `examples`.
  - `prep` node: "Is it empty?" Yes continues to `ifReady`. No asks `prepQuestion` ("Can you empty it now?"): Yes shows the prep (liquid to the sink, scraps to the `scrapsTo` bin) and continues to `ifReady`; No ends at `cantEmptyTo` with partial points (+5), same as Prep & Sort. "Yes" (`expectedPrepAnswer`) is the full-points answer, but No is never marked wrong. If the node has no `cantEmptyTo`, No is not offered.
    - "Is it empty?" is judged against the item's `start` state: with `liquid` or `food` true, the right answer is No; otherwise Yes. Answering Yes for a full item, or No for an empty one, is a miss at this node (show the item's state, e.g. "It still has coffee in it."). The `prepQuestion` answer is a player choice, so it is never a miss.
- The game stops at a leaf and shows the bin, the leaf's `note` (e.g. the Blue Bin's note about lids) and the item's `reason`.
- **Correct** = the leaf reached is the item's `exitNode` or one of its `alsoExitNodes`. Two routes that reach the same bin are both fair (e.g. cereal box as paper or as packaging), so never mark one of them wrong.
- **Exceptions:** if an item has `exception: true`, the flow's leaf is not its bin. When the player reaches the `exitNode`, show "Good reasoning, but this one is an exception" plus the real bin and `reason`, and count it correct.
- If the player goes wrong, show the first node where their answer left the item's route, and the `reason`.
- Purpose: teach a method that works for unknown items.
- **Played in chapters, not levels** (section 7.2). A chapter only asks the questions taught so far. When an item's route reaches a question from a later chapter, the walk stops there and counts as correct: "Not hazardous and not alcohol, so it goes on to the next question. You'll learn that in Chapter 2." Answering wrongly before that point is a miss as usual.

## 5. Interactions (acceptance criteria)

All interactions use **Pointer Events** (one code path for touch + mouse) and each must have a **keyboard / button alternative** (e.g. "Pour" button that runs the same animation).

### 5.1 Pour
- Player drags the container over the sink zone.
- While over the sink, rotating it (two-finger rotate, or drag horizontally while held, or a rotate handle) past ~100° makes liquid flow; the fill level drops smoothly.
- Liquid stops if tilted back below the threshold or moved off the sink.
- Done when fill level reaches 0. State `liquid` becomes `false`.
- Pouring anywhere other than the sink: liquid spills, short hint "Pour it into a sink or drain."
- Keyboard alternative: focus item, press "Pour" button → plays the pour.

### 5.2 Lid
- For containers that need their lids attached, a loose cap appears near the container.
- Player drags the cap onto the container neck.
- The cap snaps on within ~24 px.
- State `lid` becomes `true`.
- Plastic bottles and suitable plastic containers keep their lids on.

### 5.3 Remove Lid
- For glass jars and bottles, the lid starts attached.
- Player drags the lid away from the container.
- The detached lid is shown beside the container.
- State `lid` becomes `false`.
- The player must remove the lid before scraping food residue.
- The metal lid and empty glass container are both recyclable.

### 5.4 Scrape
- Food residue shown as blobs inside the container.
- Player rubs/swipes over the residue; each blob clears after enough swipe distance.
- Scraps must be dragged (or auto-flicked) to the Green Bin.
- State `food` becomes `false`.

### 5.5 Rinse
- Press and hold the item under the tap; a progress ring fills over ~1.5 s.
- State `dirty` becomes `false`.

### 5.6 Fallback actions
- `tape` (tape battery terminals), `flip` (read a label like "compostable" or a hazard symbol). The `separate` action was removed in 0.3.1 (it only existed for the greasy pizza box, which no longer has it).
- Prototype: one tap + short animation + a sentence explaining the action.

## 6. Scoring and feedback
- +10 correct bin with correct state.
- 0 right bin but a prep step missed: the item loses its full mark. This includes a full/dirty item in the Blue Bin (which also splashes) and a lid left off or battery ends not taped.
- +5 partial (the bin named by the item's `cantEmptyTo` leaf, e.g. Garbage, when it could not be emptied).
- −5 wrong bin.
- +2 straight-in bonus in Prep & Sort: an item with no prep steps, binned with no tool presses. Speed never counts (no time limit, section 14.5).
- Every result shows the item's one-line `reason`. Feedback copy is short, friendly and never shaming.
- End of a level (Learn the Rules, Which Bin?, Bin Day): the score, the accuracy, and the items missed. Buttons, as in 16.4 (Summaries): **Next** or **Try Again** (primary), **Play Again** (outline), **Practice Missed Items** (a link, when something was missed), and the sorting book link ("Review all N in your sorting book" when more than three were missed). No **All levels** button: the back arrow does that (17.5, 17.7).
- Today's sort has its own summary (17.1).

## 7. Levels

### 7.1 Which Bin? and Bin Day: four levels
From `items.json` → `level` and `levels[]`. Levels rise in difficulty, and **every level mixes bins**, so no level can be passed by tapping the same bin each time (no bin is more than about half of a level).

| Level | Name | What makes it harder |
|---|---|---|
| 1 | Basics | Obvious items, but every kind of bin appears |
| 2 | Everyday mix-ups | Things most people get wrong anywhere (glass vs. jars, batteries, greasy boxes) |
| 3 | Toronto surprises | Local rules that differ from elsewhere (coffee cups, chip bags, diapers, any light bulb) |
| 4 | Details matter | Look-alikes where one detail changes the bin (clean vs. soiled plate, roll vs. used towel) |

Both steps use the same levels. Bin Day gets harder on its own as prep steps appear (glass jar in level 2, taping a lithium battery in level 4).

### 7.2 Learn the Rules: chapters of the tree
From `items.json` → `chapters[]` (section 8). Each chapter **introduces** some questions of the flow tree:

| Chapter | Name | Introduces | Its items |
|---|---|---|---|
| 1 | Danger first | Hazardous? Alcohol? | 10 items whose route ends there, plus 5 ordinary items to rule out |
| 2 | What is it mostly? | The four-way choice (food/organics, paper, packaging, something else) | 15 food/organics and something-else items, plus 2 paper/packaging items that stop at the next chapter |
| 3 | Paper | Tissue/napkin? Chemicals? Dirty from food? | 10 |
| 4 | Packaging | Empty? Compostable? | 10 |

- **An item's chapter is worked out, not listed:** it's the highest chapter that introduced any question on the item's route (from `exitNode`). Adding an item puts it in the right chapter automatically.
- `alsoPlays` adds items from **later** chapters to an earlier one, so players learn to rule things out (e.g. a water bottle in Chapter 1: not hazardous, not alcohol, move on). Their walk stops at the first question the chapter doesn't teach yet (section 4.3).
- The items of a chapter = its own items + its `alsoPlays`, each once. This is the fixed item set the API checks (section 14.5).

### 7.3 Unlocking and saved progress
- **Nothing is locked** (replaced by section 17.5). Every level and chapter in every step can be played at any time; the game recommends an order instead.
- **When the data's level layout changes** (the `major.minor` part of `version` changes, e.g. 0.2.x → 0.3.0), saved progress on the device is cleared once, because old progress refers to old levels. A patch bump (0.3.0 → 0.3.1, e.g. a reworded reason) keeps progress.

## 8. Data

All game content comes from `data/items.json`. **No disposal rule may be hard-coded in JS.** Changing an answer must only require editing the JSON.

Key fields (see file for full schema):
- `bins[]`: `id`, `label`, `color`.
- `flowStart`: id of the first node.
- `flowNodes[]`: the decision tree. Every node has `id` and `type`:
  - `question`: `question`, optional `examples`, `options` = exactly `yes` and `no`, each with `next` (node id).
  - `choice`: `question`, `options[]` each with `answer`, `label`, optional `examples`, `next`.
  - `prep`: `question` ("Is it empty?"), `prepQuestion`, `expectedPrepAnswer`, `liquidTo` (display text only, e.g. "sink" in "Pour it into the sink"; not a bin and not validated), `ifReady` (node id). Optional `cantEmptyTo`: a leaf with `partial: true` where an item ends if the player can't empty it now (Prep & Sort's "Can't empty it now → Garbage"); if it's missing, only "Carry it" is offered. Optional `scrapsTo` (bin id): where scraped-out food goes (the scrape gesture flicks scraps there); if it's missing, scraps just disappear. Prep & Sort reads both from this node.
  - `leaf`: `bin`, optional `note`, optional `partial: true` (player-choice outcome worth +5; no item may end there).
  The tree must be a real tree: every node reachable from `flowStart`, reached from exactly one place, no loops.
- `actions[]`: allowed action ids (remove-lid action has been added).
- `chapters[]` (Learn the Rules, section 7.2): `{ chapter, name, introduces: [node ids], alsoPlays: [item ids] }`. Validator rules: every non-leaf node is introduced by exactly one chapter; a node's chapter is never lower than its parent's; chapters are numbered 1, 2, 3… in order; `alsoPlays` items exist and belong to a later chapter; each item appears in at most one `alsoPlays`.
- `version`: `major.minor.patch`. Bump **minor** when items, levels, chapters, routes or scoring change (resets device progress and leaderboards, sections 7.3 and 14.7). Bump **patch** for wording-only fixes.
- `items[]`: `id`, `name`, `level`, `bin`, `exitNode` (the leaf its correct route ends at), `reason`, `start` (state flags), `steps` (ordered action ids), optional `alsoExitNodes`, `note`, `exception`, `verified`.

State flags used: `liquid`, `food`, `dirty`, `lid` (`false` means lid is off and must be put on), `terminals` (battery exposed). Removed in 0.3.1: the `parts` flag (with the `separate` action) and the item field `altBin` (never read). The validator rejects both with a message saying they were removed.

Optional item fields:
- `alsoExitNodes`: other leaves that are a fair route for this item. Each must end in the item's `bin`.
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

`scripts/validate.mjs` (rules in `js/validate-core.js`) fails on: unknown bins/actions/levels/state flags; duplicate or badly formatted ids; missing or empty `reason`; a flow that isn't a tree (unknown targets, unreachable nodes, a node reached from two places, loops); questions without exactly Yes/No; a `cantEmptyTo` that isn't a partial leaf, or a `scrapsTo` that isn't a bin; an `exitNode` that isn't a leaf, is a partial leaf, or leads to a different bin (unless `exception: true`); `exception: true` on an item the flow already gets right; `alsoExitNodes` ending in a different bin; steps that don't match the start state (e.g. liquid but no `pour`); and the removed fields (`flow`, `exitStep`, `altBin`, `start.parts`). It warns on `verified: false`, levels with fewer than 10 items, and items with food or liquid whose route skips the "empty it" node.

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
- All drag interactions have button/keyboard alternatives.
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
- **Shared code:** `/api` imports from `../js/` and `../data/`. Only DOM-free modules may be imported (for example state, flow, scoring, round, levels, chapters, streak, daily, book, recommend, validate-core, text, group). Never import screens, modes, interactions or anything that touches the DOM.

### 14.3 Daily streak (on the server)
- **Day:** the calendar date in `America/Toronto`, as `YYYY-MM-DD`, via `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' })`, from the **server's** clock. Changing the phone's date does nothing.
- **Counts as playing:** the server accepting Today's sort (17.1). Practice levels no longer count. Accuracy doesn't matter. Existing streaks carry on; they just need Today's sort from now on.
- **Rules** (`recordPlayDay(streak, day)` in `js/streak.js`, pure; the server calls it):
  - same day as `lastDay`: no change
  - the day after `lastDay`: `current + 1`
  - any later day, or no `lastDay`: `current = 1`
  - `best = max(best, current)`
- **Display:** a streak is "alive" if `lastDay` is today or yesterday; otherwise show 0 (don't wait for the next play to reset it).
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
      "actions": ["pour", "lid"], "gaveUp": false,    // prep-sort, in the order done
      "noops": 0,                                     // prep-sort: tool presses that did nothing (they cost the straight-in bonus)
      "walk": [ { "node": "q-hazard", "answer": "no" } ]  // ask-questions, every answer in order
    }
  ]
}
```
The server:
1. Checks the body (max 32 KB), mode, level, `dataVersion` equal to the server's `items.json` version (otherwise `409 stale_data`). For `ask-questions`, `level` means the chapter number. For `daily` (Today's sort, 17.1), `day` must be today's Toronto date (otherwise `409 stale_day`), and the player gets one accepted daily run per day (`409 already_played` for a second).
2. Checks the answers cover **every item of that level exactly once** (carried items still appear once). For `ask-questions`, that's the chapter's items (section 7.2), and a walk that correctly reaches a later chapter's question is a complete, correct answer.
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
- Only runs whose `dataVersion` has the current `major.minor` count, so a level redesign starts the boards fresh.
- Response: `{ board, period, entries, me }`. Score entries are `{ rank, nickname, score }`; streak entries are `{ rank, nickname, current, best }`. `me` is `{ rank, score }` or `{ rank, current, best }`, or `null` without a valid token. It is filled for a player without a nickname too: where they would sit.
- `limit`: default 20, max 50. Cached for 30 s per board.
- **Summaries** get the player's own places: `rank: { score: { week, all }, streak }`, each `null` when there is no place (14.5, 17.1).
- **Client:** render nicknames with `textContent` only. Never through `dom.js`'s `html` option or `innerHTML`.

### 14.8 Data model and privacy
**Collections**
- `players`: `{ _id: playerId, tokenHash, kind: "anonymous", group: string|null, nickname: string|null, createdAt, lastSeenAt, streak: { current, best, lastDay } }`. Unique index on `tokenHash`.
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
| E1–E2, G5 | not started | Embed mode, the daily item view, the demo host page and the demo reset (sections 16 and 17.8, 17.9). |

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
- Answer buttons (Yes/No, the four "What is it mostly?" options) use a **neutral** style (surface + border), never brand green, so colour never hints at an answer.
- Correct/try-again feedback keeps `--color-good` / `--color-try` plus a ✓ / ↺ symbol and text.

All text and controls must still pass section 11 contrast. Add a small test or script that checks the contrast ratio of each text/background token pair listed above.

### 15.3 UI/UX pass
**Section 16.3 (game style) and 16.4 (sheet layout) win wherever they differ from this section.**

Plain, polished mobile game, not a form. Concrete changes (from a review at 390×844):

**Home:** see section 16.4, the one place the Home screen is described.

**Game screens (all three steps)**
- Top bar: back, title **without truncation** (short titles: "Learn · Ch. 2", "Which Bin? · Basics", "Bin Day · Basics"), and a progress bar "Item 3 of 12" instead of the "1 / 12" chip. Score shown as "Score 120" next to it (never "pts", 17.1).
- The item (picture + name) is the hero: larger picture, centred, name under it. "Read label" stays as a secondary button.
- Feedback card: one heading ("Right!" / "Not quite"), the bin row once, the reason, then the Next button. Don't repeat the bin name twice.

**Bin Day**
- Every on-screen control is labelled or explained: the rotate handle gets a label ("Tilt"), the loose cap is visibly a draggable cap, the sink shows "Pour here" while dragging. The hint line under the scene says the **next** thing to do for this item ("Drag the bottle over the sink"), updating as steps complete.
- "Can't empty it now" is a real secondary button, not a text link.

**General**
- One primary button per screen; secondary actions as outline buttons.
- Motion: short transitions between screens and a small celebration on level clear; all disabled under `prefers-reduced-motion`.
- Keep every rule in sections 9–11 (no new dependencies, 44 px targets, keyboard alternatives, no `innerHTML` for player text).

### 15.4 Guided tutorials (coach marks)
The tutorial intro text stays short (2–3 lines). The real teaching happens **inside the example**, one instruction at a time, pointing at the control to use.

- **Coach mark:** a highlight around the target control, a short instruction bubble next to it, and the rest of the screen dimmed. The bubble never covers its target. Screen readers get the instruction through `aria-live="polite"`, and focus moves to the target.
- **Only the target works** during a guided step; other controls are inert until it's done. A wrong drop or tap shows the bubble's text again, gently.
- **Gestures get a "Show me"** link that plays a ghost-finger animation of the drag/tilt/twist (skipped under reduced motion), and the keyboard/button alternative is named in the bubble ("…or tap Pour out").
- **"Skip tutorial"** is always available. Finishing marks the tutorial done for that step (existing behaviour).
- **Round 9, taps are judged by element, not by position (iOS):** the dimmed layer is visual only and never takes a tap. A tap or click is allowed only when its target is the current step's control (the element inside its `data-guide` target), the bubble and its buttons (Skip tutorial, Show me), or the band's Back arrow. Any other tap is ignored and the bubble says the instruction again. No hit-testing by coordinates, and the coach does not use `visualViewport` offsets for `position: fixed` placement (iOS draws fixed elements against the layout viewport).
- **Round 9, Back and Skip during a tutorial:** Back (the band's arrow) always works and leaves the tutorial without marking it seen. Skip (the bubble's button, by tap, Enter or Space) ends the tutorial and marks it seen.
- **Round 9, the intro screen:** the content starts right under the band, and "Skip tutorial" is on screen without scrolling at 375 × 667 and taller.
- **Round 9, checks:** the layout script plays each tutorial to the end with real taps in WebKit (iPhone SE and iPhone 13), once with the page scrolled 100 px before step 2, and presses Skip at step 2 and step 4. Playing the three tutorials on the owner's iPhone is the final check.
- **Round 10, the glow is on the control itself:** the target gets the class `coach-target` (a gold outline), so the highlight can't be missing or drift from it. The dim is drawn in page coordinates and scrolls with the page by itself.
- **Round 10, the coach scrolls only when a step opens:** never on the player's scroll or a resize (on iOS a scroll hides the toolbars, which is a resize; that pulled the page back up). During a tutorial the game screen keeps its full height and the room for a pinned bubble is added below it, so the page can scroll a target above the bubble.
- **Round 10, Back and Next in the bubble:** the bubble shows `‹ Back`, the step number ("3 of 14") and `Next ›`, then Skip tutorial. Back shows the earlier steps again ("Done ✓"; nothing on the page acts while looking back). Next moves forward through steps already seen, and on the open step it moves on from a "read this" step; on a step that waits for a tap it is disabled. The one-row bubble (last step only) has Back and Skip.
- **Round 10, "read this" steps:** `wait: { type: 'next' }` points at something (`item`, `question`) and says why, and Next moves on. Every tutorial opens with one on the item, and every Learn the Rules answer is explained by a read-this step before it ("Is it a container for alcohol? No, it held coffee." then "So the answer is No. Tap No."). A read-this step may sit over the rest of the screen on a short phone (it keeps only its own targets clear).
- Steps are **data**, in `js/tutorials/tutorial-data.js`: `guide: [{ text, targets, wait, doneIf?, showMe? }]`. `targets` are `data-guide` names (`answer-no`, `choice-packaging`, `bin-blue`, `tool-pour`, `item`, `question`, `sink`, `tilt`, `cap`, `next`). `wait` is `{ type: 'event', event }` (`answered`, `over-sink`, `poured`, `lid-on`, `binned`, `next`), `{ type: 'next' }` (a read-this step), or `{ type: 'timer', ms }`. `doneIf` skips a step an earlier event already did (a pour made with the button before the tilt step). `showMe` plays the "Show me" ghost finger.
- **Events carry their target.** The game emits `{ type, target }` (`js/guide/bus.js`), where `target` is the control that caused it, so a step checks the control, not just the event type. A button alternative named in the bubble (Pour out, Lid on) is a target and reports itself with its own name.
- **Files:** `js/guide/bus.js` (events, the target names, the gate), `js/guide/steps.js` (judging a step, pure), `js/guide/coach.js` (the highlight, the bubble, the dim, the wrong-tap repeat), `js/guide/ghost.js` (the "Show me" finger), `js/guide/seen.js` (the seen flag, `sortright.tutorials.v1`).
- **The bubble never covers its target, the question or item, or a drop zone** (the sink, the neck). It sits below the target, then above, then pinned to the bottom, then the top: the first place that clears them. Pinned, it leaves room under the screen (a fixed-height spacer, so the layout doesn't move) and scrolls the question or item and the target above it; a target above the screen is brought back into view first. At 300×420 it is often pinned.
- **A step opens to its tutorial the first time** (the seen flag), then straight to its level list. "How to Play" always replays it.
- **Skip tutorial** (in the bubble and on the intro) marks the tutorial seen and goes to that step's level list. Finishing the example marks it seen too. The seen flag is the only thing a first open depends on.
- **The steps as written** (the texts are in `tutorial-data.js`): Learn the Rules uses the coffee cup (chapter 4), with the answers from the 15.4 list and a last step about chapters. Which Bin? uses the banana peel: look at the item (Next), tap Green Bin, then the last step. Bin Day uses the water bottle: look at the item (Next); drag over the sink or tap Pour out; turn the handle around the bottle (a circular turn, past the threshold in pour.js) or tap Pour out; drag the cap or tap Lid on; drag into the Blue Bin; then the last step.
- **The last step names the real button:** `{label}` in a step's text is the label of the control it waits for ("Finish tutorial" in a tutorial), read from the element, not typed in. The tilt handle is labelled "Tilt" (no icon-only controls, 15.3). "Show me" turns the ghost round the bottle.
- **The result card stays on screen** on the last step. The bubble never covers it or its Finish button. If the full text won't fit beside it, the one-line text is used, and then the one-row bubble at the top, with the card scrolled below it.
- **Only the target works** during a guided step. A tap anywhere else is ignored (judged by element, round 9) and repeats the instruction, and keys go through the same gate.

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
| E1 | not started (waiting for the owner's plan review) | 16.5 embed mode + 16.6 daily item view |
| E2 | not started | 16.7 demo host page with all three entry points (16.2) |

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
- Bin buttons: their bin colour, an icon above the label, the same flat bottom edge in a darker shade of the bin colour. Layout: **row 1: three equal tiles; row 2: two tiles, each half the width** (Blue, Green, Garbage / Special drop-off, Return for deposit). Never one row of five.
- Progress inside a level: a **segmented bar**, one segment per item: done = gold, current = white, upcoming = translucent white.
- Stars: 0–3 per level/chapter (≥70% = 1, ≥85% = 2, 100% = 3), stored with progress.

#### Visual rules (ui-fixes-2)
- **Band titles are one size** (1.5 rem, Baloo 800) on every screen. Card headings are smaller (lead titles 1.25 rem, summary headings 1.35 rem, card titles 1.15 rem), body text smaller again. The band title is always the largest text on the screen.
- **Step rows:** see 16.4 (Home).
- **Items are the focus:** on Which Bin? and Today's sort the item sits in a white hero tile, about 40% of the space above the bin sheet, centred. Learn the Rules shows the item as a large centred hero; "Read label" is a small text link under the name. Bin Day shows the item larger in the scene. After an answer the item stays centred in the space above the result card.
- **Hover never moves a tile or a bin.** Only a real press moves the bin down (`:active`). Hover only darkens a bin's colour slightly, inside `@media (hover: hover)`. The tutorial's target ring does not move with the bin.
- **Resume and Start over** are 12 px apart.
- **Delete my data** is an outline button in the danger colour (border and text), full width at the bottom of Profile. Its confirmation is unchanged.
- **Open:** on Bin Day the sink's rim reaches the scene box's right edge (within 2 px at 390 px wide). The Which Bin? item artwork has padding inside its box, so it draws smaller than the box.

#### Spacing
The spacing and layout rules (ui-layout). They apply to every screen.
- **Fluid type and spacing (ui-fluid):** every spacing token, the gutter and every font size are `clamp(min, fluid, max)` in rem in `css/theme.css` and `css/style.css`. The minimum is the value at 300 px wide; the maximum is 1.15 times that, reached at 448 px. Written in rem, so the user's font size setting still scales them. Extra height never scales text: the height band decides what shows, and extra height goes into capped gaps between sections.
- **Floors (never change):** body text is at least 14 px (`--fs-body-min`), and every tap target is at least 44 px. The audit (Home, the level list and the sorting book at 300, 360, 375, 390 and 1280) found and fixed the step descriptions, the book count line, the level tips and the step counts below 14 px, and the step rows' text buttons below 44 px. **Exceptions** (labels, not body text): the "Start Here" and "Recommended" chips, the pill numbers ("0 of 12", the points count) and the step badge numbers. Bin Day's compact tools are 36 px tall with a 44 px touch area.
- **Exception to the fluid rule:** the 10 px insets of the step rows and the Sorting Book row are literal values (the owner's choice). They do not scale with the tokens.
- **One left edge.** Every screen's content starts at `--gutter` from the screen's left edge: the band title, the band tagline, the progress bar and "Item N of M", section headings and the outer edge of every tile. The band's padding is `--gutter` on both sides. The back button keeps its 44 px hit area and is offset with a negative margin (`-16 px` left, `-10 px` right) so its chevron, not its box, sits on the gutter; the title then follows the chevron at `--space-2`. The bottom sheet is the exception: it runs to the screen edge, and the bins in it sit on the gutter.
- **Rhythm.** Inside a tile: padding `--space-4` (`--space-3` at 340 px or less). Between related lines in a tile: `--space-1` or `--space-2`. Between tiles in a list: `--space-3`. Between sections (lead card, Practice, sorting book, links): `--space-5`.
- **Icons.** Every icon with a label is a flex row with `align-items: center`. Icons are 16, 20 or 24 px only. The item pictures, the Profile hero coin and the summary's large stars (40 px) are illustrations, not icons. Home's rows and lead card use full line boxes, so no descender is cut (16.4). Other Baloo labels use `text-box: trim-both cap alphabetic` where the browser supports it (Firefox does not yet; its labels can sit 1 to 3 px low. Accepted.). A play triangle is nudged 2 px down (`translate(0, 2px)`), since its visual centre sits above its box centre on the play buttons. The Return for deposit ¢ is a path, not a text glyph.
- **Desktop.** The band touches the top of the page and is as wide as the column; the column is centred.
- **Checking.** `?debug=layout` draws the gutter lines and outlines every icon in a button or pill. Dev aid only: nothing changes without the parameter. The layout was measured with `getBoundingClientRect` at 390×844, 300×420 and 1280×800 (Home, a game screen, a summary, Profile, the sorting book): every left edge is the gutter within 1 px, and every icon's centre is within 1 px of its label's cap centre except the 300 px sorting book row (1.5 px: the title and count share one baseline at that width).
- **Home layout check (dev only):** `scripts/check-home-layout.mjs` (Playwright, a dev dependency; see AGENTS.md) measures Home in both lead-card states at 300, 360, 375, 390 and 1280 px: no overlapping text boxes, nothing outside its card, the lead card's 12 px gap, 56 px action row and equal 16 px padding, Play across the content box, the 6 px visible title gap, the 10 px insets, the 14 px badge-to-text gap, the 2 px padding offset, and no sideways scroll.

### 16.4 Sheet layout (every screen)
- **Top band** (`--color-brand`, white text, `js/band.js`; the same colour as 16.3 says the band uses): back ‹ (a 44 px icon button with a name) when inside a game; a short title that never truncates (`Which Bin? · Basics`, `Learn · Ch. 4`, `Bin Day · Basics`, `Today's sort`; a tutorial example reads `Learn: example`, `Which Bin?: example`, `Bin Day: example`); score or streak/points pills; on game screens a segmented progress bar and `Item 4 of 12`. Tutorial examples show no counter and no score. **✕ close** on the right, always present in embed mode (E1).
- **Home** (current, from ui-fixes-3). Measured at 300, 360, 375, 390 and 1280, both states:
  1. **Lead card** (Today's Sort or Done for Today): title (1.15 line height), then a 4 px gap to the description (1.3 line height), then 12 px to a 56 px action row. Padding 16 px on all four sides; both cards are the same height and top at every width. **Today's Sort** has the brand outline and a gold Play button across the content box at every width. **Done for Today** is a plain tile (2 px grey border, grey edge): the five marks (✓ green, ✗ orange, labelled "right" and "not right") and **Replay** after them, its right edge on the content edge, at most 200 px wide. When "Replay Today's Items" doesn't fit, Replay shows only the ↺ icon (44 px, with the label and a tooltip). The count, the marks and the score come from one stored record (score, correct, total, marks): one wrong answer is 4 of 5 with score 35.
     - **Short screens (460 px tall or less): a one-row lead card.** Today's Sort: the title on the left and a compact gold Play (44 px, icon and "Play") on the right. Done for Today: "Done" (in the display face) and then "· 3 of 5 · Next in 22 h" (in the body font, at body size) on the left, on one line. If that does not fit, "Next in" is dropped first ("· 3 of 5 · 22 h"); the line is never cut off with an ellipsis at 300, 360 or 375 px wide. The ↺ Replay icon button (44 × 44, labelled "Replay Today's Items", with a tooltip) on the right; the marks are hidden. Both cards are the same height, with 16 px padding on all four sides; the brand outline is on Today's Sort only. Above 460 px tall the card is as described above.
  1b. The band holds the streak pill and the points pill (unchanged).
  2. **Step rows** under "Practice": the number badge, the title with "n of 4" after it and, on Step 1 for new players, the **Start Here** chip (a flag icon and the words) after the count, then the description line ("Chapter 1 · Danger First", "Level 1 · Basics"), then a 44 px play button on the right.
     - Insets: 10 px from the card's border on the left (the badge) and on the right (the play button). 14 px from the badge to the text column. The content sits 2 px lower than centre (top padding 11 px, bottom 9 px; the row height is unchanged).
     - Title and description: line height 1 for the title; the description 1.25 with a −0.125 em top margin. The visible gap from the title's baseline to the description's capitals is 6 px. Descenders are not clipped. A description too long for the line stays on one line with an ellipsis. Band titles wrap (balanced) rather than being cut off when the Score pill leaves no room. The locked redeem row may wrap inside its card. A level summary has no result lines, so its box takes no space.
     - **Start Here:** the chip stays on the title line after the count. The words and the flag when they fit before the play button (measured against the button's left edge minus 8 px); the flag alone when only the flag fits; hidden when even the flag would overlap the button. It never wraps onto its own line.
  3. **Sorting Book** row: the book icon, "Sorting Book" with "n of 45 mastered" under it, and a gold progress bar on the right. Same insets and vertical rule as the step rows.
  4. Bottom links: **Leaderboards**, **Profile**.
  Vertical fit (measured): Home fits without scrolling at every size in both lead-card states: 300×420, 360×640, 375×667, 390×844 and 1280×800 (checked by `scripts/check-home-layout.mjs`). The fit is closed: the short-screen lead card (below) and the compact trims make it fit.

- **Points glyph (U3b):** every points amount uses the sparkle, in gold (`js/icons.js`): the Home pill, the summary's "+N Sortify points" lines (a pale gold line with the coin), Profile's balance coin and history. Never $, ¢ or a leaf. The score is never called points.
- **Summaries (U3b, polish):** one hero tile holds the stars (level only), the heading, "N of M right · Score S", the points and streak rows, and, when nothing was missed, "Every item in the right bin. Nice!" in muted text under the score. Then the rows below, then the buttons. Sortify points are shown only as a coin line, never as the big number.
  - **Headings:** a level at 70% or more reads "<Level> cleared" (Next is the primary button). Under 70%: "Not Cleared Yet", and **Try Again** is the primary button. Today's Sort reads "Done for Today" (Home is primary). Never "Good practice!" under 70%.
  - **Worth another look:** at most three missed items, each in a tile with its reason. More than three: the link "Review all N in your sorting book". At 460 px tall or less: one item, so the buttons stay on screen (the same link).
  - **Buttons:** Next (or Try Again) is the primary button; **Play Again** is an outline button (cleared levels and practice only, since under 70% Try Again is the same thing); **Practice Missed Items** is a link. No "All levels" button: the back arrow does that. Visible at 390×844 and 300×420 without scrolling.
- **Round 8, never lock scrolling (the rule from now on):** nothing clips. The game screens are sized to the visible height (100dvh, for sizing only), but the page and every scrolling box still scroll whenever content does not fit. No `overflow: hidden` on the app shell or on the result card, and no `touch-action: none` or touchmove blocking on an ancestor of a scrolling box.
- **Round 8, the result reason:** the reason box is a touch-scrollable box (`overflow-y: auto`) between the heading row and Next. It is measured after layout and again when its card changes size (js/scroll-fade.js); it has no max-height when the text fits, and shows whole lines with a fade when it does not. Next is always in view.
- **Round 8, the coach (tutorials):** the bubble is placed against the visible height (the visual viewport, which on iOS excludes the toolbars). Resizes are batched into one frame and changes under 2 px are ignored. The dimmed cells and the ring sit under the bubble, so Skip works by tap, Enter and Space. The coach scrolls its target into view when needed.
- **Round 8, Learn the Rules, taller screens:** the answer trail shows only the most recent answer, as one line.
- **Round 8, WebKit checks:** the layout script runs the iPhone SE and iPhone 13 profiles in WebKit (Safari's engine): the intro's Skip, the coach's Skip on the three tutorials, "What is it mostly?" reachable and tappable, a long reason scrolling by touch, and no clipped content. Playing the three tutorials to the end is checked by hand on the owner's iPhone.
- **Round 7, visible height:** the game screens (Which Bin?, Today's Sort, Bin Day, Learn the Rules) fill the visible height exactly (100dvh less the safe areas) and never grow the page, so an iPhone with its toolbars shown does not scroll. The layout script checks a visible height of 750 px inside a 390 × 844 layout. The bottom sheet of the game screens has no negative bottom margin.
- **Round 7, result card:** the reason box fills the space between the heading row and Next, and scrolls (with the fade, in whole lines) only when the text is longer. Next is always in view.
- **Round 7, Which Bin? and Today's Sort over 460 px tall:** the bottom sheet is at least 256 px: the heading, three lines of reason and Next fit from the start, the bins sit at the bottom of the sheet before an answer, and the item tile does not move when the result appears.
- **Round 7, Learn the Rules on short screens:** the answer trail and "Question n" stay hidden; the "What is it mostly?" grid shows labels only (the examples note is removed there).
- **Round 7, Learn the Rules over 460 px tall:** the item tile is about 35% of the space under the band, the same size at every step of an item; it gives room back (down to 64 px) when the question card needs it. The trail is a short scrolling list, and it is hidden on phones under 700 px tall. "What is it mostly?" is a 2 × 2 grid with each option's examples. The question card fits without a page scroll at 360 × 640, 375 × 667, 390 × 844 and 1280 × 800 (the layout script checks it).
- **Round 7, Today's Sort summary hero:** the five marks sit where a level's stars sit (✓ green, ✗ orange, as on the Done for Today card). The hero has equal space above and below its content in every state; no blank rows are reserved under the lines.
- **Round 6:** the gutter of Learn the Rules; scrolling text in whole lines with a fade (16.4); Next always in view on a result card; the band title keeps 8 px from the Score pill (16.4, "Band title").
- **Sorting book (U3 polish):** the band shows "n of m mastered" and a gold bar. Each bin has a header with its colour square, its name and "n of m mastered". Tiles: three per row at 390 (two at 340 px wide or less). A seen tile shows the picture, name and three gold marks; a hidden tile is a dashed tile with "?"; a mastered tile has a gold border; "Try Again" is a small tag on the corner. Tapping a seen tile opens its reason in a sheet.
- **Profile (U3 polish):** the band; a points tile (gold coin, the balance, "Sortify points", "–" until it loads); a grey locked row "Redeem at mobility hubs: coming soon" with a lock, outside the tile; Recent points as a tile (hidden when there is no history); the streak as a row with the flame ("Daily streak: N days (best M)"); the nickname as a row (the name or "None yet", with Change or Add) that opens an editor inline with Save and Cancel and the no-nickname note; "What we save" as a closed toggle; "Delete my data" as a text button at the bottom, with its confirmation.

- **Leaderboards:** "You're #N" is shown only to a player with a nickname and a score (or streak) above 0. The two choices (Score / Streaks, This week / All time) are radio groups: Tab moves between the groups, arrow keys (and Home / End) move and choose within one, and the chosen option keeps its focus when the board is drawn again.
- **Today's sort summary when the API is unreachable:** the three rows are a skeleton while the run is sent (retries: 1.5 s and 4 s, then up to 8 s per request). When the retries give up, one muted line says "Couldn’t save online." and the rows keep their height. With online play off, the skeleton is cleared at once. The nickname is asked for together with the run, not after it.
- **Title and description lines:** the Home rows and the level list use a 6 px visible gap (16.4, Home); the lead card uses a 4 px gap between its text boxes. Titles and descriptions use full line boxes where a descender would otherwise be cut.
- **Pills never wrap** (`white-space: nowrap`), checked at a 195 px viewport (200% zoom).
- **Game screen** (U3 design): the band, then the item (picture, name, one line of state such as "Has water in it · lid off"), then the question or prep. The bins are a bottom sheet in a **row 1: three equal tiles; row 2: two tiles, each half the width**, each a full-colour tile with its icon and label. After an answer the **result card** replaces the bins in that sheet: the heading ("✓ Right!" or "↻ Not quite") and the bin as a chip on one line, the reason, and one primary button. A longer explanation (a later chapter, an exception, "Garbage is OK") sits under the reason. **Good to know**: a toggle, closed by default, that shows the exit leaf's note (the data's note, never new copy). It is shown only when that leaf has a note; the card has no other note box. Only the Learn the Rules result uses it.
- **Short screens (460 px tall or less), round 4:**
  - **Which Bin? and Today's Sort:** the bin tray is always on screen: a sticky sheet at the bottom, 160 px tall (two rows of bins, filling it). The item takes the space left above it (at least 64 px; about 95 px at 300×420). After an answer the result card fills the same sheet: the heading and the bin chip on one line (the chip may shrink its padding), the reason and notes, then **Next**, all in view. The reason and the notes scroll inside the card when they are long; the heading and Next do not. The item does not move when the result appears. No page scroll at 300×420 (checked by ).
  - **Bin Day:** the same card rule: a long reason scrolls inside the result card at 300×420 (accepted by the owner, round 4); the page does not scroll.
  - **Learn the Rules at 300×420:** the question card is below the fold and the page scrolls (about 190 px). Open: not part of round 4.
  - **Band title:** one line at every width. It starts at 1.2 rem on a 300 px screen and shrinks (js/band.js) until it fits; below 1.2 rem it ends in an ellipsis, never a second line. At 300 px, "Which Bin? · Everyday mix-ups" and "Which Bin? · Toronto surprises" end in an ellipsis (open: the owner decides how to shorten them).
  - **Level meta line** ("Not played yet · 12 items"): the parts stay whole. When the line wraps, the dots go, so no line starts or ends with "·".
  - **Names stay whole:** a bin name ("Special Drop-Off") never breaks; the arrow line ("Propane Cylinder → Special Drop-Off") may wrap before the bin name. A hyphenated level name stays whole ("mix-ups").
  - **Gutter (round 6):** the Learn the Rules item and question card sit on the band's gutter (12 px at 300 px wide), not inset.
  - **Scrolling text (round 6):** a reason or an examples note that does not fit scrolls in whole lines only (no line cut through the middle), with a soft fade at its bottom edge while there is more to read. A scrolling box that overflows is reachable by keyboard (a focus stop, labelled) and by screen readers.
  - **Result card (round 6), every size:** Next is always fully in view; only the reason and notes scroll. At 390 × 844 with a long reason, Next is in view and the reason shows its first lines.
  - **Band title gap (round 6):** at least 8 px between the title's text and the Score pill; when "Step · Level" cannot keep that gap, the short form (step in the title, level under the progress bar) is used at any width. The score change refits the title.
  - **Learn the Rules "What is it mostly?" at 300 × 420 (round 6):** all four options are on screen with no page scroll. To make room: the answer trail is hidden on short screens (it stays on taller ones), the "Question n" kicker is hidden, and the item tile is 64 px. The examples note scrolls (one line visible with the fade). At 390 × 844 the four options with their examples need a page scroll of about 180 px (open: the owner decides whether tall screens should show the examples in the note as well).
  - **Accepted by the owner (round 4):** the Profile redeem row wraps inside its card at 300 px (the 14 px floor wins over one line).
  - **Learn the Rules on short screens (round 5):** the item tile takes the space left (at least 64 px; "Read label" stays under the name). The question card keeps its question and its answer buttons on screen; the examples scroll inside the card. "What is it mostly?" is a 2 × 2 grid of labels; its examples are in the scrolling note on these screens. The result card sits under the stage: its heading and Next stay in view, its reason scrolls, and the answer trail is hidden while it shows. At 300 × 420 the question card fits without a page scroll (checked by the layout script).
  - **Which Bin? and Today's Sort on short screens, the result card's Next** is in view after an answer (round 4, kept).
- **Bin Day scene:** the rules are in section 16.4a (one scene box, item slots, the over-sink position, the one message line and the tool labels).

### 16.4b Copy case and one type scale (ui-fixes-3)
- **Title Case** for titles, headings, button and chip labels, and item and bin names. Rule: every word is capitalised, except a, an, the, and, or, for, of, to, in, at, by when they are in the middle; the first and last word are always capitalised, and both halves of a hyphenated word are capitalised ("Special Drop-Off", "Return for Deposit", "Done for Today", "Today's Sort", "Pour Out", "Put Lid On", "Can't Empty", "Start Here"). Body text, hints, reasons and feedback sentences stay sentence case. `tests/title-case.test.mjs` checks the strings. Item names and bin labels are display strings in `data/items.json`; ids and rules are unchanged.
- **Navigation:** Back returns to the screen the player came from (a simple screen history in `js/main.js`). Games and summaries are not remembered, so Back never re-runs a finished game.
- **Tutorial once per step:** a step's tutorial shows the first time, whichever way the player enters (step card, play button, level row). It comes before the level the player chose; finishing or skipping it marks the step seen. After that it never shows automatically; "How to Play" still replays it.
- **Level list** (proposals-3.html frame 1): one row structure (badge, name, one meta line, play button). The "Recommended" chip sits on the name's line with the flag, as Home's Start Here does: the words and the flag when they end 8 px before the play button, the flag alone otherwise, hidden if even the flag does not fit (round 5). The stars or best % sit in the meta line. The name and the meta line have a 6 px visible gap.
- **Level meta line** (round 5): "Not played yet · 12 items" wraps only between parts; the dots go when it wraps, so no line starts or ends with "·".
- **Today's Sort and Done for Today** (frame 2): one shape and height; the five marks and Replay sit in the action row (16.4).
- **Sorting Book tiles and item sheet** (frame 3): see the book rules in section 17.7; the bin chip sits right after the item name. Round 5: a tile's "Try Again" tag is a row inside the tile (never cut off); a name has two full lines, made smaller when it needs to (never a clipped line); two tile columns at 340 px or less. The item sheet has no visible ✕: a tap outside, a swipe down of more than 60 px and Esc close it; a visually hidden "Close" button comes first for keyboard and screen-reader users.
- **Summaries** (round 5): the hero has 8 px between the stars, the heading and the score line. The buttons at the bottom, in order: the primary (Next or Try Again), Play Again (cleared levels), **Practice Missed Items** and **Review All N in Your Sorting Book** (more than three missed), the last two as full-width outline buttons in Title Case. "Worth another look" has the section gap (--space-5) above it at 460 px tall or less.
- **Points pill** (round 5): a button in the band; a tap opens Profile with the points card brought into view and focused. Its name: "Sortify points: N, open Profile". The tap area is 44 px.
- **Profile, redeem row** (round 5): the heading "Redeem Points: Coming Soon" is the body size (14 px at 300 px). It wraps inside its card only if it still cannot fit (accepted).
- **Band title** (round 5, 16.4 and 16.4b): the title never wraps and has no ellipsis. It shrinks to a floor of 1.2 rem. If "Step · Level" still does not fit, only the step stays in the title ("Which Bin?"): the level moves to the line under the progress bar ("Toronto surprises · Item 1 of 12"), or, on a summary, to a line under the title.

### 16.4a Bin Day scene (ui-fixes-2)
The Bin Day workstation (Prep & Sort) is one picture. Target: `docs/design/binday-target.html`.
- **One scene box.** A 270 x 164 unit box (one unit = 1/300 of the target frame's width, origin at x 20, y 12) meets the
  station, centred. The item stands on the left and the sink on the right, both on one counter line at y 170.
- **The sink and the counter never move.** For a given screen size they are at the same place for every item, with or
  without a state line. The state line always reserves its height (empty when the item has no state).
- **Item slots.** Each item has a fixed slot: its height is its class share of the sink's height including the tap
  (small 45%, medium 75%, large 90%), and its width is capped at 110 units. The drawing fits inside keeping its
  proportions, so thin or wide items end up smaller and nothing overflows. The slot is sized from the item's largest
  state (the union of its drawings: lid on or off, liquid, food), so the drawing never changes size during play.
  Classes: small (pop can, chicken bones, lithium battery), large (paint tin, greasy pizza box), all other items medium.
  Classes and measured bounds live in `js/art/prep-art.js` and `js/art/item-bounds.js` (art only, not disposal data).
- **Ready.** The item stands on the counter, left of the sink. The loose cap sits on the counter beside the bottle,
  about the width of its neck.
- **Over the sink.** The item hovers just above the rim, centred over the basin, drawn in front of the tap (the tap may
  be partly hidden behind it). It never reaches the title, the message or the card edge, at any size.
- **Tilt handle** (44 px touch target): above-right of the item, or above-left when there is no room on the right. It
  stays inside the card and never covers the title or the item.
- **One message line.** One grey line (14 px; 12 px at compact sizes) with its height reserved, so nothing moves when
  the text changes. Before the item is over the sink: "Next: drag it over the sink, or tap Pour out." Over the sink:
  "Over the sink: turn the handle or tap Pour out."
- **Tools:** "Pour Out", "Put Lid On", "Can't Empty" (accessible name "Can't Empty It Now"; the player's answer, labelled as a choice, not a command). The three buttons fill the row. Focus ring: 3 px, 2 px offset, as on the bins. Bin buttons: "Special Drop-off", "Return for Deposit" (display strings in items.json).
- **Reduced motion:** the item moves instantly.
- **Compact (460 px tall or less):** tools 36 px visible with a 44 px touch area; bins 6 px apart; item name 17 px.

### 16.5 Embed mode (E1, not built yet)
`index.html?embed=1` (any other existing parameters still work):
- **Hides page chrome that belongs to a full site** (page header/footer). The sheet layout (16.4) is the whole UI.
- **✕ close** sends `close` to the host (below). Progress, answers and results are saved **before** sending it, so closing never loses work. Back ‹ only navigates inside Sortify.
- **Entry parameter** `entry=home|continue|today|daily` (default `home`): `continue` opens the lead card's item directly (17.4–17.5); `today` opens Today's sort; `daily` renders 16.6.
- **Talking to the host**, in this order:
  1. `window.Sortify?.onEvent?.(event)` if the host injected it (native WebView), else
  2. `window.parent.postMessage({ source: 'sortify', ...event }, hostOrigin)` when inside an iframe. `hostOrigin` comes from `window.Sortify.hostOrigin` or the `hostOrigin` URL parameter; if neither is set, use the iframe's `document.referrer` origin. Never `'*'`.
- **Events:** `{ type: 'ready', height }` once loaded (content height in px, for hosts that size the container to fit), `{ type: 'resize', height }` when it changes, `{ type: 'close' }`, `{ type: 'open-full', entry }` (from the daily card's "Play more"), plus the existing `level_start`, `item_result`, `level_end`. No personal data in events (section 10).
- Nothing in embed mode opens new windows or navigates the top-level page.

### 16.6 Daily item view (`entry=daily`, E1, not built yet)
- **Which item:** the **first item of Today's sort** (17.1), so the pick lives in one place.
- **Options:** three bin buttons: the correct bin plus two others, picked deterministically from the date so they don't change on reload, in a stable shuffled order.
- **After answering:** ✓ or ↺, the correct bin, the item's `reason` (two lines max), and **Keep going: 4 more** → `open-full` with `entry: 'today'`, which opens Today's sort at item 2.
- The answer is saved as **item 1 of today's run** (17.4), so it counts when the player finishes Today's sort in the full game. On its own it earns nothing and doesn't keep the streak. It may send a `daily_answer` event for the host.
- Fits in **320×200** without scrolling.

### 16.7 Demo host page (`demo/index.html`, E2, not built yet)
A static page in this repo, deployed with the game, used to present the idea. It imitates a **generic parking app**, clearly marked as a demo, with **no partner logo, name or exact screens**: header text "Parking app (demo)", neutral greys, the partner teal allowed only for its buttons.

- Three scenario buttons at the top: **Home**, **Start parking**, **Charging**.
  - **Home:** a few placeholder host buttons ("New session", …) and the **Item of the day** card (16.6) in an iframe (`?embed=1&entry=daily`).
  - **Start parking:** a fake "Start session" button → a fake "Session started" status → after 1 s, entry point **B** (centred card). "Play Sortify" opens the sheet; "Not now" closes it. The 16.2 frequency rules are applied, with a **Reset demo** link that clears them.
  - **Charging:** a fake charging status ("62% · 24 min left") with entry point **C** under it.
- **The sheet:** a bottom sheet over the dimmed host, 88% tall, rounded top, grab handle; contains an iframe of `../index.html?embed=1&entry=…`. Closes on the game's `close` event, on dragging the handle down, and on tapping the dimmed area.
- Listens for `postMessage` only from the game's own origin and only messages with `source: 'sortify'`.
- Plain HTML/CSS/JS like the rest of the project; no dependencies. Works at 390×844.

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
- Closing (✕, swipe, host close, tab closed) never loses answers. Home's lead card offers **Resume: Toronto surprises, item 5 of 11**, with **Start over** as a secondary choice.
- A saved run expires after **24 hours**, or at the end of its Toronto day for Today's sort, or when `dataVersion`'s `major.minor` changes. Expired runs are discarded quietly.
- Only the finished run is sent to the server (as now), with each item's real `ms`, so resuming doesn't affect scoring or the speed checks.

### 17.5 All levels open, with recommendations
- Every level and chapter in every step is playable at any time.
- **Recommended:** in each step, the first level/chapter not yet cleared (≥70%) is that step's recommended level. It shows on Home in the step's row (16.4: the step row's description line) and in the step's level list as a "Recommended" chip (16.4b). There is no separate "Recommended" card on Home, and no stars or "Next:" line on Home.
- **Later levels** show a tip under their name, only on the row right after the recommended one: a lightbulb and "Builds on “<level>”" (16.4b). Tapping still starts the level immediately, with no extra confirmation.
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
