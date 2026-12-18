# AGENTS.md

Instructions for AI coding agents working on this repository. Read `SPEC.md` first; it is the source of truth for features. This file covers how to work.

## Project summary
Sortify is a static web game that teaches Toronto waste sorting by having players act out real disposal steps (pour, scrape, rinse, lid on) before choosing a bin. It is a prototype that will later be embedded in a partner mobile app's WebView.

## Stack and hard constraints
- **The game (browser code):** plain HTML, CSS, JavaScript (ES modules). **No frameworks, no bundler, no build step, no runtime npm packages.**
- **Hosted on Vercel:** the game (static files) and the API (`/api`) are one website, redeployed from `main`. Use **relative paths only** for game files: a host (e.g. the partner app) may serve the game under a sub-path.
- **The API (`/api`)** is the only backend: serverless functions on Vercel (Node 22) with MongoDB Atlas (SPEC.md section 14). Its one allowed dependency is the official `mongodb` driver. No other backend, database, framework or service.
- The browser makes no network calls except loading the site's own files and calling its own `/api` (or an address a host sets in `window.Sortify.apiUrl`) through `js/online.js`. No analytics SDKs, no ML/camera features.
- **Secrets never go in the repo or the browser.** `MONGODB_URI` lives only in the API host's environment variables. The repo is public.
- No partner names, logos or brand colors in the UI. Theme only via `css/theme.css` variables.

## Run locally
`fetch()` does not work from `file://`, so serve the folder. To run the game and the API together, like Vercel (no database needed):

```
node scripts/dev-api.mjs --memory   # open http://localhost:8787 (add ?group=test to tag the player)
```

For the game alone (online features then just say "Couldn't save online"):

```
python3 -m http.server 8000   # on Windows: python -m http.server 8000
```

## Tests
Pure logic (state, scoring, flow) lives in modules with no DOM access and is tested with Node's built-in runner (no dependencies). Requires **Node 22 or newer** (glob support in `--test`). Name test files `*.test.mjs`.

```
node --test "tests/*.test.mjs"
node scripts/validate.mjs
```

Keep the quotes around the glob so Node expands it, not the shell (works the same on macOS, Linux and Windows).

Before finishing any task: run the tests and the validator, and check the browser console has no errors. The owner then checks the Vercel preview on an iPhone; that is the final check for layout and touch.

## Folder structure
```
index.html
css/theme.css          # all colors, fonts, radii as CSS variables (partner reskins here)
css/style.css
js/main.js             # boot, routing between modes and levels
js/data.js             # load + validate items.json
js/validate-core.js    # data rules shared by browser and scripts/validate.mjs - no DOM
js/state.js            # item state model (liquid, food, dirty, lid, ...) - no DOM
js/scoring.js          # scoring rules - no DOM
js/flow.js             # walks flowNodes tree; routeTo(leafId), next(nodeId, answer) - no DOM
js/host.js             # host settings: window.Sortify first, then window.SortRight (SPEC 15.1)
js/events.js           # every event for the host: window.Sortify.onEvent, or in embed mode a postMessage (js/embed.js)
js/embed.js            # embed mode (SPEC 16.5): ?embed=1&entry=, the host origin, sending to the host - no DOM
js/daily-card.js       # the Item of the Day card for ?embed=1&entry=daily (SPEC 16.6) - DOM
js/config.js           # API_URL ('' = this website); window.Sortify.apiUrl overrides (null = off)
js/streak.js           # daily streak rules, Toronto day keys - no DOM, used by the server
js/levels.js           # each step's levels; Learn the Rules groups and run picks - no DOM, used by the server
js/group.js            # clean the optional ?group= tag from QR links - no DOM, used by game and API
js/online.js           # the ONLY module that calls the API: player, results (with retries), nickname, delete
js/privacy.js          # privacy note text, the OK, clearing sortright.* keys - no DOM
js/nickname.js         # nickname format, shared by the profile screen and the API - no DOM
js/leaderboard-screen.js # leaderboard screen for one step and level (plain; textContent only)
js/recommend.js        # cleared levels, stars, recommended level and tips - no DOM
js/run-save.js         # the run in progress, saved after every answer (sortright.run.v1) - no DOM
js/stars.js            # filled and outline stars (inline SVG)
js/band.js             # the top band (16.4): back, title, pills, progress bar - DOM
js/screens.js          # menu screens: Home, tutorial, level list, summaries, load error - DOM
js/book-screen.js      # the sorting book (17.7) - DOM
js/where.js            # What Goes Where groups and one item's route lines (17.7a) - no DOM
js/where-screen.js     # What Goes Where page and the route block on the book sheet (17.7a) - DOM
js/sort-my-item.js     # Sort My Item: one question at a time, Back One Step, the bin at the end (17.7b) - no DOM
js/sort-my-item-screen.js # Sort My Item screen, opened from Home (17.7b) - DOM
js/profile.js          # the profile screen (14.4, 14.8, 16.4) - DOM
js/icons.js            # icons drawn in code (16.3); points use the sparkle - no DOM
js/dom.js              # small DOM helpers: data text is always set as text, never as HTML
js/debug-layout.js     # ?debug=layout: gutter lines and icon outlines (dev aid) - DOM
js/text.js             # player-facing copy built from data - no DOM
js/book.js             # sorting book marks, shared by the device and the server - no DOM
js/progress.js         # best accuracy per mode and level; storage wrapped - no DOM
js/rewards.js          # Sortify points rules (17.2) from data/rewards.json - no DOM
js/boot-check.js       # plain script: says so when the modules can't load
js/modes/feedback-parts.js # the result card's non-empty parts - no DOM
js/daily.js            # Today's sort: the same five for a Toronto date, the done-today marker, the embed hook - no DOM
js/dialogs.js          # pop-ups (<dialog>): privacy note, first nickname
js/guide/seen.js        # the tutorial seen flag, sortright.tutorials.v1 (no DOM)
js/tutorials/tutorial-data.js  # intros and the three walkthroughs' text (SPEC 15.4)
js/tutorials/walkthrough-frame.js # the band, page swap, green answer and shared cards every walkthrough uses - DOM
js/tutorials/learn-walkthrough.js # Learn the Rules tutorial: step-by-step pages (SPEC 15.4) - DOM
js/tutorials/sort-walkthrough.js  # Which Bin? and Bin Day tutorials: step-by-step pages (SPEC 15.4) - DOM
js/scroll-fade.js       # scrolling text in whole lines, the bottom fade, keyboard focus when it overflows - DOM
js/modes/round-screen.js # the frame all three modes share: top bar, pills, feedback card, Next, events
js/modes/bin-buttons.js  # the bin buttons and their row, reset and marks (Which Bin?, Bin Day, walkthroughs)
js/modes/quick-sort.js
js/modes/prep-sort.js   # also toolsForLevel()
js/modes/ask-questions.js
js/modes/station.js     # the Bin Day workstation: buttons only, Empty fades the contents, one lid toggle (rounds 21-22)
js/interactions/fallback.js   # one tap + short animation (lid, lid off, tape, flip)
js/art/                 # SVG drawing functions for items and bins
data/items.json
api/                    # Vercel functions: one file per route, HTTP wiring only
api/_lib/               # API logic: pure functions taking a db argument (testable without a database)
api/_lib/memory-db.js   # in-memory stand-in for MongoDB, used by tests and dev-api --memory
api/_lib/limits.js      # hourly rate-limit counters (new players per IP, runs per player), shared by players.js and results.js
vercel.json             # ships data/items.json and js/ with the API functions
scripts/validate.mjs    # data validator (Node, no deps) - also run by CI
scripts/dev-api.mjs     # game + API on localhost:8787, like Vercel; --memory needs no database
scripts/setup-db.mjs    # creates the database indexes once (node --env-file=.env scripts/setup-db.mjs); not run on every cold start
scripts/demo-data.mjs   # demo players and Today's sort runs for showing the leaderboards (add|remove --yes); every doc has demo: true
.github/workflows/validate.yml
.github/pull_request_template.md
tests/
docs/embed-test.html   # dev only: the Item of the Day card in a 320x200 frame, the full game in a frame, the message log
demo/                  # E2 demo mockup page (SPEC 16.7): two fake phones, pretend parking and bike apps, that open Sortify at its entry points; rules.js holds the 16.2 frequency rules, map.js the drawn bike map
```

## Rules about disposal content (important)
- **Never hard-code which bin an item goes in.** All rules, reasons and questions come from `data/items.json`.
- **Do not change any `bin`, `exitNode`, `exception`, `reason` or `steps` value, or the questions in `flowNodes`,** unless the human asks or gives a source. These rules are checked against City of Toronto / Circular Materials guidance.
- Do not add new items with guessed answers. If asked to add items, mark them `"verified": false` and list them in your summary for a human to check in Toronto's Waste Wizard.
- Feedback copy: short, friendly, never shaming. Always show the item's `reason`.

## Code conventions
- Bin Day is buttons only (round 21, owner's decision): no drag gestures. If a gesture is ever added back, use **Pointer Events** (one code path for touch and mouse) and give it a button/keyboard alternative that calls the same function.
- Keep modules small and single-purpose (aim < 200 lines). `fallback.js` exports `start(itemEl, state, onDone, opts)` and `stop()`.
- State changes go through `state.js`; interactions never mutate state objects directly.
- Wrap `localStorage` access in try/catch; the game must work without it.
- Respect `prefers-reduced-motion`.
- No `alert()`, `confirm()`, `prompt()` or new windows.
- Minimum touch target 44×44 px. Bins must be identifiable by label/icon, not only color.
- Graphics are simple inline SVG drawn in code. Do not add copyrighted images, characters or logos.

## Data loading and validation
- All data loading goes through `loadGameData(url)` in `js/data.js`. No other module fetches data.
- URL is `hostSetting('dataUrl') ?? 'data/items.json'` (js/host.js: window.Sortify, else window.SortRight). If a custom URL fails, fall back to `data/items.json`.
- Validate in the browser with the same rules as `scripts/validate.mjs`. Put the shared rules in a DOM-free module (e.g. `js/validate-core.js`) and import it from both the browser loader and the Node script, so the rules never drift apart.
- Invalid items are logged to the console and skipped; the game must not crash on bad data.
- Do not build a write API or admin backend. New items are added by pull request (SPEC.md 8.1).
- If you change the `items.json` schema, update `scripts/validate.mjs`, SPEC.md section 8 and the PR template in the same change. The schema is the contract with the partner app.

## API conventions (SPEC.md section 14)
- **Players:** one anonymous player per device, made once the player taps OK on the privacy note (e.g. after scanning a venue QR code), optionally tagged with `?group=` from the link. Host sign-in is not part of this project (SPEC.md 14.4): don't build `hostToken` or `POST /api/session/host`. No passwords, emails or test accounts. Every player ends in the same Bearer token (SPEC.md 14.4).
- **Group tags are not secrets** and may be in the query string; tokens are secrets: never commit, log or put them in URLs.
- **Keep it simple** (owner's decision): no offline queue for results (retry twice in memory, then "Couldn't save online"), no local streak (the streak lives on the server), no time limits on play.
- **Offline first:** with the API down, no connection or blocked storage, the game must still play every mode normally. Never await the API before showing a result.
- **The server re-scores everything** by importing `../js/scoring.js`, `../js/state.js`, `../js/flow.js` and `../data/items.json`. Never trust a score, accuracy or streak sent by the client. Only import DOM-free modules into `/api`.
- **Reuse one `MongoClient`** per function instance (module-scope cache). Never open a client per request.
- **Tokens:** store only `sha256(token)`. Never log tokens, `Authorization` headers or connection strings.
- **Player-written text** (nicknames) is rendered with `textContent` only. Never with `innerHTML` or `dom.js`'s `html` option.
- **CORS:** the API's own website is always allowed; other origins only if listed in `ALLOWED_ORIGINS` (e.g. the partner app later).
- **Tests run with no network and no database:** API logic lives in `api/_lib/` and takes a `db` argument; tests pass an in-memory fake.
- **Dates:** streak days and leaderboard weeks use `America/Toronto`, computed on the server for anything stored.
- **Design:** the look is set by the U3 design pass (SPEC 16.3 and 16.4) and the layout rules (SPEC 16.3, "Spacing"). Colours, fonts, radii and spacing come from `css/theme.css` variables only: `--space-1`..`--space-6` and `--gutter` for every padding, margin and gap in `css/style.css`. Font sizes use the `--fs-*` scale (the name is the px size on a 300 px screen); corners use `--radius-pill`, `--radius-large`, `--radius-medium`, `--radius`, `--radius-badge` or `--radius-small`; the chunky bottom edge under tiles and buttons is `--edge-tile`, `--edge-brand` or `--edge-band`. Reuse a variable before adding a literal; add a new variable only for a value used in more than one place. Shared pieces: bin buttons come from `js/modes/bin-buttons.js`, tutorial pages from `js/tutorials/walkthrough-frame.js`, cards from `js/learn-cards.js`. Icons are 16, 20 or 24 px. Check a layout change with `?debug=layout` and the measurements in SPEC 16.3.

## Workflow
- Work milestone by milestone (SPEC.md section 12, then section 14.10 for online features). Stop at the end of each milestone and summarize what was built, what is left, and anything you were unsure about.
- **Rounds:** UI work happens in rounds on one branch (now `ui-fluid`). Each round: one commit, push, send the Vercel preview link, stop for the owner's review. Don't start the next round, or other work (e.g. E1), until the owner says so.
- **One branch per milestone** off `main` (e.g. `online-o4`), with small, reviewable commits (e.g. `feat(pour): tilt-to-pour over sink`). No stacked branches. Merge into `main` with `--no-ff` only when the owner says so; pushing `main` deploys to Vercel.
- If a requirement in SPEC.md is unclear or conflicts with this file, ask rather than guess. This file wins on how; SPEC.md wins on what.

## Definition of done (per feature)
- Works with touch and mouse, and has a keyboard/button alternative.
- No console errors; `node --test "tests/*.test.mjs"` passes.
- Looks right at 360 px and desktop widths.
- Reads all rules from `items.json`.
## UI/UX skills
- The UX rules are in `.ux-profile.md` (Sortify's settings and overrides) and `.claude/skills/` (VectorLab UI/UX skills, MIT; the licence is `.claude/skills/LICENSE-vectorlab-ux-skills`).
- Before any UI, CSS or copy change, read `.ux-profile.md` and the skill that matches the task. The profile's "Agent rules" list says which: `page-patterns` for a new screen, `spacing` and `viewports` for layout, `typography`, `colour-palette`, `loaders` for anything async, `empty-states`, `verbs`, `errors` and `labels` for copy, `surfaces` for overlays, `motion`, `reduced-motion` and `transitions` for motion.
- Run `ux-audit` and take screenshots **only when the owner asks** (they are expensive). A normal UI round: tests, validator, a short report of what changed and what you couldn't check, then stop.
- Where the profile's overrides and a skill's default disagree, the profile wins.

## iPhone Safari rules
The owner tests on an iPhone (Safari). These come from real-device bugs; SPEC 16.4 "iPhone Safari" has the details.
- Never lock scrolling: no `overflow: hidden` on the app shell, screens or result card, and no `touch-action: none` or touchmove blocking above a scrolling box.
- `100dvh` is for sizing only; content that doesn't fit still scrolls. `100vh` includes the toolbars.
- No `visualViewport` offsets on `position: fixed`. A resize (toolbars hiding on scroll) must never scroll the page.
- Judge taps by element (`event.target.closest(...)`), never by coordinates.
- Desktop Chrome and WebKit emulation don't show Safari's toolbars, so say what you couldn't check instead of claiming it works.

## Layout check (dev only)
`scripts/check-home-layout.mjs` measures Home in both lead-card states at 300, 360, 375, 390 and 1280 px: no text boxes
overlap, nothing (play button, chip, Replay) leaves its card, the card's padding and gaps, Play's width, the visible gap
between a title and its description, and no sideways scroll. It uses Playwright, which is a **dev dependency only**
(the game itself has no runtime npm packages). To run it:

```
node scripts/dev-api.mjs --memory             # in one terminal: the game on localhost:8787
npm install                                    # once: installs Playwright (dev dependency)
node scripts/check-home-layout.mjs             # uses the Chrome on this machine
node scripts/check-home-layout.mjs --shots out/ # also saves the Home screenshots in out/
```
If Chrome isn't installed, run `npx playwright install chromium` once. The script exits 1 when a check fails. Its WebKit checks need `npx playwright install webkit`; if that download isn't possible, skip them and say so (don't retry).
