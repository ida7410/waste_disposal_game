# SortRight — Prototype Spec

A web prototype of a waste-sorting game that teaches Toronto residents how to dispose of items correctly by **acting out the real steps** (pour, scrape, rinse, put the lid on), not just picking a bin. It is planned to be integrated into a partner mobile app later, so it must be mobile-first, self-contained and easy to embed.

> **Using this with a coding agent:** give the agent this file, `AGENTS.md`, and `data/items.json`, then say:
> "Build the prototype described in SPEC.md, following AGENTS.md. Start with Milestone 1 and stop for review at the end of each milestone."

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
- Three game modes (section 4), 40 items in 4 levels (`data/items.json`).
- Two fully built interactions: **pour** and **lid**. Then **scrape** and **rinse** if time allows. Remaining actions (`separate`, `tape`, `flip`) can fall back to a single tap with a short animation.
- Toronto rules only.
- Hosted on Vercel: the static game and its small API on one website (section 14.2). Every mode plays fully without a connection.
- Online features (section 14): an anonymous player per device (with an optional group tag from the venue's QR link), server-scored results, a daily streak kept on the server, and later leaderboards, through the API and MongoDB Atlas. The game stays fully playable without them.

### Out of scope
- Any ML, camera or image recognition.
- Accounts with login (email, password, social sign-in). Later, identity can come from the partner app (section 14.9).
- Any partner branding, logos or names in the UI until approved. Use a neutral theme.
- Collecting personal data. Online features store only a random player ID, an optional group tag, an optional nickname and game answers (section 14.8).
- Test accounts, offline result queues and a local (device-only) streak: removed to keep the prototype simple.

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
- **All three steps are open from the start.** The order is a suggestion: a player with no progress sees a "Start here" label on Step 1. Nothing is locked between steps; levels inside a step still unlock as in section 7.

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
- **"Can't empty it now" button** for items with liquid or food: choices are "Carry it" (item moves to an inventory slot and comes back 2 items later) or "Garbage" (partial points). Blue Bin while full = no points for that item (and a splash).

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

### 5.1 Pour — Priority 1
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

### 5.4 Scrape — Priority 2
- Food residue shown as blobs inside the container.
- Player rubs/swipes over the residue; each blob clears after enough swipe distance.
- Scraps must be dragged (or auto-flicked) to the Green Bin.
- State `food` becomes `false`.

### 5.5 Rinse — Priority 2
- Press and hold the item under the tap; a progress ring fills over ~1.5 s.
- State `dirty` becomes `false`.

### 5.6 Fallback actions — Priority 3
- `separate` (e.g. greasy vs clean part, sleeve vs cup), `tape` (tape battery terminals), `flip` (read a label like "compostable" or a hazard symbol).
- Prototype: one tap + short animation + a sentence explaining the action.

## 6. Scoring and feedback
- +10 correct bin with correct state.
- 0 right bin but a prep step missed: the item loses its full mark. This includes a full/dirty item in the Blue Bin (which also splashes) and a lid left off or battery ends not taped.
- +5 partial ("Garbage" when it could not be emptied).
- −5 wrong bin.
- Small time bonus in Prep & Sort for skipping unnecessary steps.
- Every result shows the item's one-line `reason`. Feedback copy is short, friendly and never shaming.
- End of level: accuracy, the items missed, and a "Practice missed items" button.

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
- In every step, the next level or chapter unlocks at ≥70% accuracy on the one before. Any unlocked one can be replayed.
- **When the data's level layout changes** (the `major.minor` part of `version` changes, e.g. 0.2.x → 0.3.0), saved progress on the device is cleared once, because old unlocks refer to old levels. A patch bump (0.3.0 → 0.3.1, e.g. a reworded reason) keeps progress.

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
- `items[]`: `id`, `name`, `level`, `bin`, `exitNode` (the leaf its correct route ends at), `reason`, `start` (state flags), `steps` (ordered action ids), optional `alsoExitNodes`, `note`, `altBin`, `exception`, `verified`.

State flags used: `liquid`, `food`, `dirty`, `lid` (`false` means lid is off and must be put on), `parts`, `terminals` (battery exposed).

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

`scripts/validate.mjs` (rules in `js/validate-core.js`) fails on: unknown bins/actions/levels/state flags; duplicate or badly formatted ids; missing or empty `reason`; a flow that isn't a tree (unknown targets, unreachable nodes, a node reached from two places, loops); questions without exactly Yes/No; a `cantEmptyTo` that isn't a partial leaf, or a `scrapsTo` that isn't a bin; an `exitNode` that isn't a leaf, is a partial leaf, or leads to a different bin (unless `exception: true`); `exception: true` on an item the flow already gets right; `alsoExitNodes` ending in a different bin; steps that don't match the start state (e.g. liquid but no `pour`); and the old `flow`/`exitStep` fields. It warns on `verified: false`, levels with fewer than 10 items, and items with food or liquid whose route skips the "empty it" node.

### 8.2 Data source is swappable (future API)
All loading goes through one function: `loadGameData(url)` in `js/data.js`.
- Default URL: `data/items.json`.
- Override: if the host sets `window.SortRight = { dataUrl: '<url>' }` before the game loads, use that URL instead.
- The response must match the `items.json` schema exactly, and is validated in the browser with the same rules (errors logged to console; invalid items skipped, not crashing the game).
- If the remote URL fails, fall back to the bundled `data/items.json`.

This makes `items.json`'s schema the contract with the partner: later, their backend can serve the same JSON (e.g. per city, or updated without an app release) with no game code changes.

## 9. Technical constraints
- Plain HTML, CSS and JavaScript (ES modules). **No framework, no build step, no npm dependencies at runtime.**
- Load data with `fetch('data/items.json')`.
- Graphics: simple inline SVG drawn in code. No copyrighted images, characters or logos.
- Local storage only for level progress and the player token (wrap in try/catch; game must work if storage is unavailable).
- No network calls besides loading the site's own files and its own `/api` (or an address the host sets, section 14.2). No analytics SDKs.
- Hosting: Vercel, game and API on one website, redeployed from `main`. Relative paths for game files, so a host can still serve the game under a sub-path.
- Respect `prefers-reduced-motion` (replace animations with instant state changes).

## 10. Partner-app readiness
The prototype should drop into a mobile app WebView later with minimal changes:
- Fully self-contained static files, relative paths only.
- Item data can come from the partner's own endpoint via `window.SortRight.dataUrl` (section 8.2).
- The API address can be set by the host via `window.SortRight.apiUrl` (or `null` to switch online features off), and the partner's website added to `ALLOWED_ORIGINS` (section 14.2).
- Theme through CSS custom properties in one place (`css/theme.css`) so the partner can reskin it.
- Safe-area insets respected (`env(safe-area-inset-*)`).
- An optional event hook so the host app can listen to game events without changing game code:
  `window.SortRight?.onEvent?.({ type: 'item_result', itemId, correct, bin, ms })`
  Events: `level_start`, `item_result`, `level_end`. No personal data in events.
- No pop-ups, `alert()` or new windows.

## 11. Accessibility
- All drag interactions have button/keyboard alternatives.
- Text contrast ≥ 4.5:1; bins are distinguishable by label and icon, not color alone.
- Minimum touch target 44×44 px.
- Screen-reader labels for items, bins and results (`aria-live="polite"` for feedback).

## 12. Milestones
Assumed deadline: about Dec 7, 2026 (three weeks from Nov 16). Adjust as needed.

| # | Due | Deliverable |
|---|---|---|
| 1 | Nov 29 | Project skeleton, `loadGameData` with URL override + fallback + in-browser validation, Quick Sort mode working for all 40 items |
| 2 | Dec 2 | Prep & Sort with **pour** and **lid**, contamination splash, scoring |
| 3 | Dec 4 | Ask the Questions mode, scrape + rinse (or fallbacks), level unlocks |
| 4 | Dec 6 | Polish, accessibility pass, mobile testing, deploy (Vercel), pilot |

## 13. Open questions
- Exact deadline and pilot location.
- Does the partner app need a specific WebView API or event format?
- Host sign-in (14.4, way 3): how will the partner's app identify its user to the game? Proposed: a short-lived token signed by the partner's backend, passed as `window.SortRight.hostToken`. Need the format (e.g. JWT with HS256 or RS256), which claim holds the user ID, its lifetime, and how we get the key.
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
Vercel: one website (https://wastedisposalgame.vercel.app)
   ├─ the game (static files)
   └─ the API (/api, serverless functions, Node 22): holds MONGODB_URI, never sent to the browser
        ▼
MongoDB Atlas free cluster (database "sortright")
```
- **Hosting:** Vercel serves both the game and the API, so they're the same website and the game needs no API address. It redeploys from `main` on every push. GitHub Pages is not used.
- **Client config:** `js/config.js` exports `API_URL = ''`, meaning "this website". A host page or app can set `window.SortRight.apiUrl` to another address (e.g. a partner WebView), or to `null` to switch online features off.
- **Server env vars:** `MONGODB_URI`, `DB_NAME` (default `sortright`), and optional `ALLOWED_ORIGINS`: only needed for a game served from a different website (e.g. the partner app later). The API's own website never needs listing.
- **Local development:** `node scripts/dev-api.mjs --memory` serves the game and the API together on `http://localhost:8787`, like Vercel, with an in-memory database. `node --env-file=.env scripts/dev-api.mjs` uses the real database.
- **Database client:** create one `MongoClient` per function instance and reuse it across requests (cache it in module scope). The free cluster has a low connection limit.
- **Atlas setup:** one database user with `readWrite` on `sortright` only. Network access must allow the API host's changing IPs (`0.0.0.0/0`), so the password must be long and random.
- **Shared code:** `/api` imports from `../js/` and `../data/`. Only DOM-free modules may be imported (state, flow, scoring, round, validate-core, text, streak, group). Never import screens, modes or interactions.

### 14.3 Daily streak (on the server)
- **Day:** the calendar date in `America/Toronto`, as `YYYY-MM-DD`, via `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' })`, from the **server's** clock. Changing the phone's date does nothing.
- **Counts as playing:** the server accepting a full, non-practice, non-tutorial level in any mode. Accuracy doesn't matter.
- **Rules** (`recordPlayDay(streak, day)` in `js/streak.js`, pure; the server calls it):
  - same day as `lastDay`: no change
  - the day after `lastDay`: `current + 1`
  - any later day, or no `lastDay`: `current = 1`
  - `best = max(best, current)`
- **Display:** a streak is "alive" if `lastDay` is today or yesterday; otherwise show 0 (don't wait for the next play to reset it).
- **Server only.** Stored on the player document. Home shows it once `GET /api/players/me` answers; the level summary shows the streak returned with the result. There is no local streak: with no connection, no streak is shown.

### 14.4 Players
- **One anonymous player per device.** The game opens (typically from a venue's QR code) and shows the privacy note (14.8) as a pop-up over Home, once per visit until OK ("Not now" or Esc plays offline). Once the player taps OK, the client calls `POST /api/players` and shows a second pop-up to pick a nickname (Continue is disabled while the box is empty; Skip leaves it unset). Until OK nothing is sent. The OK is kept in `sortright.privacy.v1`. The server makes a `playerId` (UUID) and a `token` (32 random bytes, base64url), stores only `sha256(token)`, and returns both once. The client keeps `localStorage` key `sortright.player.v1`: `{ playerId, token }`, and authenticated requests send `Authorization: Bearer <token>`. A device that already has a player keeps it.
- **Lost storage = new player.** Accepted for the prototype. Say so in the privacy note.
- **Group tag** (optional): the QR link can carry `?group=venue-a`. Lower case, 1–32 characters `a-z`, `0-9`, `-` (`js/group.js`, shared by game and API); anything else is ignored. It's not a secret: it only says where players came from (a venue, a class). It's sent once, when the player is created, stored on the player and copied onto each of their results. A device keeps its first group.
- **New players per IP:** at most 1000 per hour, so a whole venue sharing one Wi-Fi is never blocked; it only stops bulk creation by a script. Counted by a hash of the IP, never the IP itself.
- **Host sign-in** (later, O6, once the partner says how their app identifies users; see section 13): the host app sets `window.SortRight.hostToken`; the client sends it once to `POST /api/session/host`; the server checks it, finds or creates the player for that partner user (`kind: "host"`, `hostUserIdHash`), and returns `{ playerId, token }`. When `hostToken` is present, the client never creates an anonymous player.
- **No passwords, emails or test accounts.**
- **Nickname** (optional, O4): 3–16 characters, letters, digits, space, `_` and `-`, trimmed, no leading/trailing spaces, blocked-words check on the server (case- and spacing-insensitive). Not unique. Players without a nickname are not shown on leaderboards.
- **Default label** in the player's own view: "Player" plus the last 4 hex digits of the ID.

### 14.5 Submitting results
After a full, non-practice level, the client sends the **answers**, not the score:

`POST /api/results` (auth required)
```json
{
  "runId": "uuid made by the client (makes retries safe)",
  "mode": "quick-sort | prep-sort | ask-questions",
  "level": 1,
  "dataVersion": "0.2.0",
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
1. Checks the body (max 32 KB), mode, level, `dataVersion` equal to the server's `items.json` version (otherwise `409 stale_data`). For `ask-questions`, `level` means the chapter number.
2. Checks the answers cover **every item of that level exactly once** (carried items still appear once). For `ask-questions`, that's the chapter's items (section 7.2), and a walk that correctly reaches a later chapter's question is a complete, correct answer.
3. Re-scores each answer: Quick Sort with `scoreSort`; Prep & Sort by replaying `actions` with `applyAction` from `createItemState`, then `scorePrep` (an action that can't be applied in order makes the run invalid); Ask the Questions by replaying `walk` with `startWalk`/`answerWalk`, then `scoreQuestions`.
4. **No time limit** (owner's decision, 2026-12-03): runs are never rejected for being fast. Each item's `ms` is stored with the result, only to see where people hesitate.
5. **Rate limit:** at most 30 accepted runs per player per hour; otherwise `429`.
6. Stores the run (with the player's `group`, the Toronto `day` and `week`), updates `bests` and the streak (14.3), and returns `{ score, accuracy, correct, total, streak, best: { score, isNew } }`. Also returns `rank: { week, all }` (each `{ rank, score }` or `null`), this player's place on this level this Toronto week and all time (14.7).
7. Same `runId` again: returns the stored response, doesn't count twice.

**Client:** sends the run without waiting (the summary shows the local result straight away). If the request fails with no connection, a timeout (8 s), a server error or `429`, it retries **in memory** up to twice (after about 1.5 s and 4 s). Then it gives up and the summary says "Couldn't save online." Other `4xx` answers aren't retried. Nothing is stored on the device for later. On success the summary adds "Saved online. Daily streak: N days." (plus "New best!").

### 14.6 Streak on the server
See 14.3: the streak lives only on the server.

### 14.7 Leaderboards (O5)
Two general boards for the whole game, not one per level. Both list only players with a nickname.
`GET /api/leaderboard?board=points|streaks&period=week|all&limit=20` (auth optional)
- **Points:** a player's points are the sum of their **best score on each level** (each Which Bin?, Bin Day and Learn the Rules level or chapter counts once), so replaying a level never adds points. `period=week` uses each level's best run from Monday 00:00 to Sunday 23:59 Toronto time (`results.week`); `period=all` uses `bests`. Ties: whoever's last best was set first. A player with 0 points has no place.
- **Streaks:** the daily streak as it shows today (a streak not kept alive shows 0; 14.3). Ordered by current streak, then best streak, then name. Unnamed players come after named ones on a tie. A streak of 0 has no place. There is no period for streaks.
- Only the current data layout counts: a record counts when its stored `dataVersion` has the current major.minor (so a level redesign starts the points board fresh; a wording fix doesn't).
- Returns `{ board, period, entries, me }`. Points entries: `{ rank, nickname, points }`; streak entries: `{ rank, nickname, current, best }`. `me` is `{ rank, points }` or `{ rank, current, best }`, filled when a valid token is sent, even without a nickname. A missing or unknown token is ignored, not an error.
- `limit` max 50. Responses are cached for 30 s per server instance (`api/_lib/leaderboard.js`); the summary's own places are not cached.
- **Summary:** each saved run returns `rank: { points: { week, all }, streak }`: this player's place on each board, or `null`. The level summary shows them (14.5).
- **Client:** one **Leaderboards** entry on Home (online only), with Points (This week / All time) and Streaks. Nicknames are rendered with `textContent` only.

### 14.8 Data model and privacy
**Collections**
- `players`: `{ _id: playerId, tokenHash, kind: "anonymous"|"host", group: string|null, hostUserIdHash (host players only), nickname: string|null, createdAt, lastSeenAt, streak: { current, best, lastDay } }`. Unique index on `tokenHash`; unique partial index on `hostUserIdHash`.
- `results`: `{ _id, playerId, runId, mode, level, dataVersion, score, accuracy, correct, total, items: [{ itemId, outcome, correct, points, ms }], group, day, week, createdAt, response }`. Unique index `{ playerId, runId }`; index `{ mode, level, week, score: -1 }`.
- `bests`: `{ _id: "<playerId>:<mode>:<level>", playerId, nickname, mode, level, dataVersion, score, accuracy, achievedAt }`. A run on a newer `major.minor` replaces an older best even if its score is lower. Index `{ mode, level, score: -1, accuracy: -1, achievedAt: 1 }`. When a nickname changes, update it here too.
- `limits`: rate-limit counters, `{ _id: "<key>:<hour>", count, expiresAt }` with a TTL index on `expiresAt`.

**Per-item results** (`results.items`) are what tell us which items people get wrong, and `group` lets us compare venues. That's the project's success measure (section 1), so keep them.

**Privacy**
- In-game note before the first upload: "We save a random player ID, where you scanned the code (if the link says), the nickname you choose (optional), and your answers. No email or real name. Don't use your real name as a nickname."
- `DELETE /api/players/me` deletes the player, their results and bests. Only after the server confirms does the client clear every `sortright.*` key on the device (player, level progress, privacy OK), so a failed delete can be tried again.
- Never log tokens, `Authorization` headers or `MONGODB_URI`.

### 14.9 API reference
All responses are JSON. Errors: `{ "error": { "code": "snake_case", "message": "for developers" } }`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | `{ ok: true, dataVersion }`; checks the DB connection |
| POST | `/api/players` | – | `{ group? }` → create an anonymous player → `{ playerId, token }` |
| POST | `/api/session/host` | – | **Later (O6).** `{ hostToken }` → `{ playerId, token }` (14.4) |
| GET | `/api/players/me` | yes | `{ playerId, kind, group, nickname, streak, bests }` |
| PATCH | `/api/players/me` | yes | **O4.** `{ nickname }` (or `null` to clear) |
| DELETE | `/api/players/me` | yes | **O4.** Delete everything about this player |
| POST | `/api/results` | yes | Submit a run (14.5) |
| GET | `/api/leaderboard` | optional | **O5.** `?board=points|streaks&period=week|all&limit`; 14.7 |

- **CORS:** the API's own website is always allowed; other origins only if listed in `ALLOWED_ORIGINS`; handle `OPTIONS` preflight; allow headers `Authorization, Content-Type`.
- **One auth module:** every player ends in the same Bearer token, checked by one server helper (`api/_lib/auth.js`), so adding host sign-in later changes one route, not the rest of the API.

### 14.10 Online milestones
| # | Status | Deliverable |
|---|---|---|
| O1 | done | Streak rules in `js/streak.js` (pure). (The local streak on Home was later replaced by the server streak.) |
| O2 | done | `/api` skeleton: config, DB client reuse, CORS, error format, `/api/health`, `POST /api/players` (with group tag), auth helper, `GET /api/players/me`. `js/config.js`, `js/online.js` with timeouts. `scripts/dev-api.mjs`. |
| O3 | done | `POST /api/results` with server re-scoring, rate limits, idempotency, server streak and bests; client retries in memory; summary and Home show the server streak. |
| O4 | done | `PATCH/DELETE /api/players/me`, nickname rules (format shared in `js/nickname.js`, blocked words on the server), privacy note pop-up (nothing sent until OK), then a nickname pop-up with Skip/Continue, plain profile screen: nickname, streak, delete my data with an on-screen confirmation. |
| L1 | done | **Levels redesign (v0.3.0), before O5:** new mode names and Home order (section 4), mixed-difficulty levels (7.1), Learn the Rules chapters with `chapters[]` and its validator rules (7.2, 8), progress reset on `major.minor` change (7.3), API chapter handling (14.5), tests updated for 45 items. |
| O5 | done | `GET /api/leaderboard`: two general boards, points (week and all time) and streaks, `me` with a token; places on the summary; a plain Leaderboards screen from Home (`js/leaderboard-screen.js`). |
| O6 | | **When the partner defines it:** host sign-in, `window.SortRight.hostToken` → `POST /api/session/host`. Needs the partner's token format and signing key. |

Each milestone: tests pass with no network and no database (14.11), then stop for review.

### 14.11 Testing the API
- Put request handling in pure functions under `api/_lib/` that take a `db` argument; the files in `api/` only wire HTTP to them.
- Tests use an **in-memory fake** of the few collection methods used (`findOne`, `insertOne`, `updateOne`, `find().sort().limit()`, `aggregate` where needed), so `node --test "tests/*.test.mjs"` needs no database or network.
- Must-have tests: re-scoring matches the client for all three modes on every item; a tampered score is ignored; missing/duplicate items rejected; fast runs accepted (no time limit); same `runId` counted once; streak rules across days, gaps and the Toronto midnight boundary; group tags cleaned; retries stop after two; leaderboard ties and hidden players without nicknames (O5); nickname validation (O4); CORS rejects unknown origins.