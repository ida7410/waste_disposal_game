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
- Runs as a static site on GitHub Pages. Works offline after first load.
- Online features (section 14): daily streak, anonymous player profile with optional nickname, server-scored results and leaderboards, through a small API and MongoDB Atlas. The game stays fully playable without them.

### Out of scope
- Any ML, camera or image recognition.
- Accounts with login (email, password, social sign-in). Later, identity can come from the partner app (section 14.9).
- Any partner branding, logos or names in the UI until approved. Use a neutral theme.
- Collecting personal data. Online features store only a random player ID, an optional nickname and game answers (section 14.8).

## 3. Users and context
- Toronto residents, likely on a phone, often for under a minute at a time.
- Must work one-handed with touch, and also with mouse and keyboard.
- Target viewport 360–430 px wide (portrait). Must not break on desktop.

## 4. Game modes

### 4.1 Quick Sort (tap a bin)
- One item at a time. Player taps (or clicks, or uses the keyboard on) one of the bins in `bins`. No dragging in this mode; drag gestures belong to Prep & Sort.
- Quick Sort is about choosing the bin only. It does not check or change item state.
- For items with `steps`, the feedback lists the prep in plain words, e.g. "Before binning: pour it out, put the lid on." Checking state is Prep & Sort's job.
- Correct: short positive feedback + the item's `reason`.
- Wrong: show the correct bin and the `reason`. No harsh "Wrong!" copy.

### 4.2 Prep & Sort (the main mode)
- The item appears in its `start` state (e.g. bottle with liquid, lid off).
- A small "workstation" shows the tools needed for this level: sink/tap, Green Bin for scraps, and the bins.
- The player must perform the item's `steps` (in any reasonable order unless the item says otherwise), then put it in the correct bin.
- **Bins check state, not just item.** Dropping a still-full container in the Blue Bin triggers a splash animation that stains a paper item in the bin, plus an explanation of contamination.
- **Not every item needs prep.** A clean, empty can should go straight in. Doing unnecessary steps costs a little time but is not "wrong".
- **"Can't empty it now" button** for items with liquid or food: choices are "Carry it" (item moves to an inventory slot and comes back 2 items later) or "Garbage" (partial points). Blue Bin while full = no points for that item (and a splash).

### 4.3 Ask the Questions (decision flow)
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
From `items.json` → `level`:
1. Easy
2. Toronto surprises
3. Garbage traps
4. Special drop-off

Unlock the next level at ≥70% accuracy. Allow replaying any unlocked level.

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
- `items[]`: `id`, `name`, `level`, `bin`, `exitNode` (the leaf its correct route ends at), `reason`, `start` (state flags), `steps` (ordered action ids), optional `alsoExitNodes`, `note`, `altBin`, `exception`, `verified`.

State flags used: `liquid`, `food`, `dirty`, `lid` (`false` means lid is off and must be put on), `parts`, `terminals` (battery exposed).

Optional item fields:
- `alsoExitNodes`: other leaves that are a fair route for this item. Each must end in the item's `bin`.
- `exception: true`: the item really breaks the flow's rule, so its `exitNode` leaf's bin differs from its `bin` (e.g. "compostable" coffee pods → Blue Bin, while the flow sends compostable items to Garbage). The `reason` must explain the exception.
- `verified: false`: not yet checked against Waste Wizard; validator warns.

Routes are not stored on items. Code works them out from the tree (`js/flow.js` exports `routeTo(leafId)` returning the node/answer steps from `flowStart`).

### 8.1 Adding items (no API in the prototype)
There is deliberately no write API. GitHub Pages can't host one, and every new item must be checked against Toronto's rules before players see it.

Process:
1. Edit `data/items.json` (GitHub web editor is fine) on a branch.
2. Run `node scripts/validate.mjs`.
3. Open a pull request. The template asks for Waste Wizard results for each new item.
4. A GitHub Action runs the validator on every PR. A teammate reviews and merges. GitHub Pages redeploys automatically.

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
- Local storage for progress, streak, player token and the results outbox (wrap in try/catch; game must work if storage is unavailable).
- No network calls besides loading the site's own files and, when configured, the SortRight API (section 14). No analytics SDKs.
- Respect `prefers-reduced-motion` (replace animations with instant state changes).

## 10. Partner-app readiness
The prototype should drop into a mobile app WebView later with minimal changes:
- Fully self-contained static files, relative paths only.
- Item data can come from the partner's own endpoint via `window.SortRight.dataUrl` (section 8.2).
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
| 4 | Dec 6 | Polish, accessibility pass, mobile testing, deploy to GitHub Pages, pilot |

## 13. Open questions
- Exact deadline and pilot location.
- Does the partner app need a specific WebView API or event format?
- Host sign-in (14.4, way 3): how will the partner's app identify its user to the game? Proposed: a short-lived token signed by the partner's backend, passed as `window.SortRight.hostToken`. Need the format (e.g. JWT with HS256 or RS256), which claim holds the user ID, its lifetime, and how we get the key.
- Should rules be re-checked against Toronto's Waste Wizard before the pilot? (Recommended: yes, check every item.)
- Online features: which host for the API once the partner app uses it? (Vercel Hobby is non-commercial only.)

## 14. Online features: streak, players, leaderboard

Build these **logic first**. Screens get plain, functional UI now (text, numbers, a simple list); visual design comes later.

### 14.1 Principles
- **Offline first.** Every mode plays exactly as today with no API configured, the API down, or storage blocked. Online features add to the game; they never block it.
- **The server decides scores.** The client sends what the player did; the server re-scores it with the same modules the game uses (`js/scoring.js`, `js/state.js`, `js/flow.js`, `data/items.json`). A score sent by the client is never trusted.
- **Minimal data.** A random player ID, an optional nickname, game answers. No email, real name, location or device fingerprint.
- **One way in.** All network calls go through `js/online.js`, the same way all data loading goes through `js/data.js`.

### 14.2 Architecture
```
GitHub Pages (game, unchanged hosting)
   │  HTTPS + JSON, CORS-allowed origin
   ▼
API: serverless functions in /api (Vercel, Node 22)
   │  holds MONGODB_URI, never sent to the browser
   ▼
MongoDB Atlas free cluster (database "sortright")
```
- **Client config:** `js/config.js` exports `API_URL` (the deployed API base URL, or `''` for offline-only). A host can override it with `window.SortRight.apiUrl`. For development only, `localStorage` key `sortright.apiUrl` also overrides it (to test against `scripts/dev-api.mjs`). Empty URL = online features hidden, no requests made.
- **Server env vars:** `MONGODB_URI`, `DB_NAME` (default `sortright`), `ALLOWED_ORIGINS` (comma-separated, e.g. `https://ida7410.github.io,http://localhost:8000`). The API's own website never needs listing. The game is deployed both on GitHub Pages and with the API on Vercel (`https://wastedisposalgame.vercel.app`); testers use the Vercel address.
- **Database client:** create one `MongoClient` per function instance and reuse it across requests (cache it in module scope). The free cluster has a low connection limit.
- **Atlas setup:** one database user with `readWrite` on `sortright` only. Network access must allow the API host's changing IPs (`0.0.0.0/0`), so the password must be long and random.
- **Shared code:** `/api` imports from `../js/` and `../data/`. Only DOM-free modules may be imported (state, flow, scoring, round, validate-core, text). Never import screens, modes or interactions.

### 14.3 Daily streak (works with no API)
- **Day:** the calendar date in `America/Toronto`, as `YYYY-MM-DD`, via `Intl.DateTimeFormat('en-CA', { timeZone: 'America/Toronto' })`.
- **Counts as playing:** finishing a full, non-practice, non-tutorial level in any mode. Accuracy doesn't matter.
- **Rules** (`recordPlayDay(streak, day)` in `js/streak.js`, pure):
  - same day as `lastDay`: no change
  - the day after `lastDay`: `current + 1`
  - any later day, or no `lastDay`: `current = 1`
  - `best = max(best, current)`
- **Display:** a streak is "alive" if `lastDay` is today or yesterday; otherwise show 0 (don't wait for the next play to reset it).
- **Storage:** `localStorage` key `sortright.streak.v1`: `{ current, best, lastDay }`.
- **When online** (14.6), the server's streak is shown instead, and the local one is only a fallback when offline. The local streak is not uploaded: it can't be verified.

### 14.4 Players and sign-in
The game is meant to run inside the partner's app, whose users already have accounts. So the game never has its own email/password login: it either borrows the host app's identity or uses an anonymous player. Every way in ends with the same thing, a SortRight `token`.

**Token and storage (all three ways):** a `token` is 32 random bytes, base64url. The server stores only `sha256(token)`. The client keeps `localStorage` key `sortright.player.v1`: `{ playerId, token }`, and every authenticated request sends `Authorization: Bearer <token>`.

1. **Anonymous player** (stand-alone game, e.g. GitHub Pages). On the first finished level with an API configured, the client calls `POST /api/players`. The server makes a `playerId` (UUID) and a token and returns both once. **Lost storage = new player.** That's accepted for the stand-alone prototype. Say so in the privacy note.
2. **Test account** (now, for testing the "signed-in" path before the partner integration). A test account is a player created by `scripts/create-test-player.mjs` with `kind: "test"` and a label (e.g. "Tester A"). The script prints the player's token once; that token is the **access code**. It also prints a **sign-in link** with the code: `https://wastedisposalgame.vercel.app/#signin=<code>` (`GAME_URL` changes the address). The team keeps the codes privately (password manager), never in the repo.
   - In the game, a plain **"Use a test account"** screen (reached from Home) has one field for the code. The client stores it as the token and calls `GET /api/players/me`: valid → it saves `{ playerId, token }` and shows "Signed in as Tester A"; invalid → "That code didn't work." and nothing is saved. "Sign out" clears `sortright.player.v1`.
   - **Sign-in link:** opening it signs the tester in. The game reads the code only from the `#` part, which browsers never send to servers (so it never reaches server logs), removes it from the address bar at once (`history.replaceState`), then checks it with `GET /api/players/me` and shows "Signed in as Tester A" (or "That sign-in link didn't work.") on Home. The code may remain in that device's browser history; that's accepted for test accounts, which can be revoked any time.
   - Codes are never put in the query string (`?…`) or any other part of a URL, which servers do see.
   - The same code works on any device, so a tester's streak follows them between phones, which is what the host sign-in will do for real users.
   - Revoke a code by re-running the script with `--revoke <label>` or with `DELETE /api/players/me`.
3. **Host sign-in** (later, once the partner says how their app identifies users; see section 13). The host app sets `window.SortRight.hostToken` before the game loads: a short-lived token signed by the partner's backend that names their user. The client sends it once to `POST /api/session/host`; the server checks the signature and expiry, finds or creates the player for that partner user (`kind: "host"`, `hostUserId` stored as a hash), and returns `{ playerId, token }` like the other two ways. When `hostToken` is present, the client never creates an anonymous player and hides the test-account screen.

No passwords or email addresses are stored by SortRight in any of these.
- **Nickname** (optional): 3–16 characters, letters, digits, space, `_` and `-`, trimmed, no leading/trailing spaces, blocked-words check on the server (case- and spacing-insensitive). Not unique. Players without a nickname are not shown on leaderboards.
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
1. Checks the body (max 32 KB), mode, level, `dataVersion` equal to the server's `items.json` version (otherwise `409 stale_data`; the client drops the run).
2. Checks the answers cover **every item of that level exactly once** (carried items still appear once).
3. Re-scores each answer: Quick Sort with `scoreSort`; Prep & Sort by replaying `actions` with `applyAction` from `createItemState`, then `scorePrep` (an action that can't be applied in order makes the run invalid); Ask the Questions by replaying `walk` with `startWalk`/`answerWalk`, then `scoreQuestions`.
4. **No time limit** (owner's decision, 2026-12-03): runs are never rejected for being fast. Each item's `ms` is stored with the result, only to see where people hesitate.
5. **Rate limit:** at most 30 accepted runs per player per hour, and 5 new players per IP per hour; otherwise `429`.
6. Stores the run, updates `bests` (14.7) and the streak (14.6), and returns `{ score, accuracy, correct, total, streak, best: { score, isNew }, rank: { week, all } }`.
7. Same `runId` again: returns the stored response, doesn't count twice.

**Outbox:** if the request fails (offline, 5xx, timeout after 8 s), the client keeps the body in `localStorage` key `sortright.outbox.v1` (max 20 runs, oldest dropped) and retries on the next boot and after the next level. `4xx` responses (other than 429) are dropped from the outbox, not retried.

The level summary screen shows the local result immediately, as now, and adds the server's rank and streak when the response arrives.

### 14.6 Streak on the server
- Same rules as 14.3, but `day` comes from the **server's** clock in `America/Toronto` when the run is accepted. Changing the phone's date does nothing.
- Stored on the player document. `GET /api/players/me` returns it with the "alive" rule applied.

### 14.7 Leaderboards
`GET /api/leaderboard?mode=prep-sort&level=1&period=week|all&limit=20` (auth optional)
- **Ranks** each player by their **best score** on that mode and level. Ties: higher accuracy first, then whoever reached it first.
- **period=all** reads `bests`. **period=week** uses runs from Monday 00:00 to Sunday 23:59 Toronto time, best score per player (aggregation on `results`).
- **Only** players with a nickname, and only full, non-practice runs. Test accounts (`kind: "test"`) never appear on leaderboards, and their results are left out of the "which items do people get wrong" numbers, so testing doesn't skew the pilot.
- Returns `{ entries: [{ rank, nickname, score, accuracy }], me: { rank, score } | null }`. `me` is filled when a valid token is sent, even without a nickname.
- `limit` max 50. Cache responses for 30 s.
- **Client:** render nicknames with `textContent` only. Never through `dom.js`'s `html` option or `innerHTML`.

### 14.8 Data model and privacy
**Collections**
- `players`: `{ _id: playerId, tokenHash, kind: "anonymous"|"test"|"host", label: string|null, hostUserIdHash: string|null, nickname: string|null, createdAt, lastSeenAt, streak: { current, best, lastDay } }`. Unique index on `tokenHash`; unique sparse index on `hostUserIdHash`. `label` is set only for test accounts.
- `results`: `{ _id, playerId, runId, mode, level, dataVersion, score, accuracy, correct, total, items: [{ itemId, outcome, correct, points, ms }], day, week, createdAt }`. Unique index `{ playerId, runId }`; index `{ mode, level, week, score: -1 }`.
- `bests`: `{ _id: "<playerId>:<mode>:<level>", playerId, nickname, mode, level, score, accuracy, achievedAt }`. Index `{ mode, level, score: -1, accuracy: -1, achievedAt: 1 }`. When a nickname changes, update it here too.
- `limits`: rate-limit counters, `{ _id: "<key>:<hour>", count, expiresAt }` with a TTL index on `expiresAt`.

**Per-item results** (`results.items`) are what tell us which items people get wrong. That's the project's success measure (section 1), so keep them.

**Privacy**
- In-game note before the first upload: "We save a random player ID, the nickname you choose (optional), and your answers. No email or real name. Don't use your real name as a nickname."
- `DELETE /api/players/me` deletes the player, their results and bests, and clears local storage on the client.
- Never log tokens, `Authorization` headers or `MONGODB_URI`.

### 14.9 API reference
All responses are JSON. Errors: `{ "error": { "code": "snake_case", "message": "for developers" } }`.

| Method | Path | Auth | Purpose |
|---|---|---|---|
| GET | `/api/health` | – | `{ ok: true, dataVersion }`; checks the DB connection |
| POST | `/api/players` | – | Create an anonymous player → `{ playerId, token }` |
| POST | `/api/session/host` | – | **Later (O6).** `{ hostToken }` → `{ playerId, token }` (14.4, way 3) |
| GET | `/api/players/me` | yes | `{ playerId, kind, label, nickname, streak, bests }`. Also how a test access code is checked (14.4, way 2) |
| PATCH | `/api/players/me` | yes | `{ nickname }` (or `null` to clear) |
| DELETE | `/api/players/me` | yes | Delete everything about this player |
| POST | `/api/results` | yes | Submit a run (14.5) |
| GET | `/api/leaderboard` | optional | 14.7 |

- **CORS:** allow only origins in `ALLOWED_ORIGINS`, plus the API's own website (when the game is served from the same host as the API); handle `OPTIONS` preflight; allow headers `Authorization, Content-Type`.
- **One auth module:** all ways of signing in (14.4) end in the same Bearer token, checked by one server helper (`api/_lib/auth.js`), so adding host sign-in later changes one route, not the rest of the API.

### 14.10 Online milestones
| # | Deliverable |
|---|---|
| O1 | `js/streak.js` (pure) + local streak recorded at level end and shown as text on Home. No API. |
| O2 | `/api` skeleton: config, DB client reuse, CORS, error format, `/api/health`, `POST /api/players`, auth helper, `GET /api/players/me` (enough to check a code). `scripts/create-test-player.mjs` (create/revoke test accounts). `js/config.js`, `js/online.js` with timeouts. Plain "Use a test account" screen (sign in with a code, sign out). |
| O3 | `POST /api/results` with server re-scoring, plausibility, rate limits, idempotency; client outbox; summary shows server rank/streak. |
| O4 | Server streak (14.6), `GET/PATCH/DELETE /api/players/me`, nickname rules, privacy note. |
| O5 | `GET /api/leaderboard` (week and all) + a plain leaderboard screen per mode and level. |
| O6 | **When the partner defines it:** host sign-in, `window.SortRight.hostToken` → `POST /api/session/host` (14.4, way 3). Needs the partner's token format and signing key. |

Each milestone: tests pass with no network and no database (14.11), then stop for review.

### 14.11 Testing the API
- Put request handling in pure functions under `api/_lib/` that take a `db` argument; the files in `api/` only wire HTTP to them.
- Tests use an **in-memory fake** of the few collection methods used (`findOne`, `insertOne`, `updateOne`, `find().sort().limit()`, `aggregate` where needed), so `node --test "tests/*.test.mjs"` needs no database or network.
- Must-have tests: re-scoring matches the client for all three modes on every item; a tampered score is ignored; missing/duplicate items rejected; fast runs accepted (no time limit); same `runId` counted once; streak rules across days, gaps and the Toronto midnight boundary; leaderboard ties and hidden players without nicknames; nickname validation; CORS rejects unknown origins.