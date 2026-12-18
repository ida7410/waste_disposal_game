# Sortify (prototype)

A web game that teaches Toronto waste sorting by acting out the real steps: pour it out, scrape it, put the lid on, then pick the bin.

- `SPEC.md`: what to build
- `AGENTS.md`: how to build it (for people and AI coding agents)
- `data/items.json`: all items, bins, sorting questions and answers

## Run locally
The game and its API together, like the live site (no database needed):
```
node scripts/dev-api.mjs --memory
```
Then open http://localhost:8787 (add `?group=test` to tag the player). For the game alone, `python -m http.server 8000` and open http://localhost:8000; saving online then just says "Couldn't save online". (Opening `index.html` directly won't load the JSON.)

## Tests (Node 22+)
```
node --test "tests/*.test.mjs"
node scripts/validate.mjs
```

## Deploy
The live site is **https://sortify-capstone.vercel.app**: Vercel serves the game and the API together and redeploys from `main` on every push. GitHub Pages is not used.

## Adding or editing items
All answers live in `data/items.json`. Rules were checked on 2026-11-26 against City of Toronto and Circular Materials guidance.

1. Look the item up in Toronto's Waste Wizard (toronto.ca/WasteWizard).
2. Add it to `data/items.json` on a new branch (GitHub's web editor works).
3. Run `node scripts/validate.mjs` (or let GitHub run it on your pull request).
4. Open a pull request, fill in the checklist, and have a teammate review it.

Merging to `main` updates the live site.

Item fields: `id` (lowercase-with-dashes), `name`, `level` (1-4), `bin`, `exitNode` (the leaf of the question tree it ends at), `reason` (one sentence), `start` (e.g. `{"liquid": true}`), `steps` (e.g. `["pour", "lid"]`). See SPEC.md section 8.

## Using a different data source
A host app can serve the same JSON from its own server by setting `window.Sortify = { dataUrl: "https://..." }` before the game loads (the older `window.SortRight` name still works). If that URL fails, the game uses the bundled file.

## Online features (API)
The game works fully without a connection. Online, every device gets an anonymous player, finished levels are re-scored and saved by the server, and the daily streak is kept there (SPEC.md section 14). The API lives in `/api` on the same Vercel site, with MongoDB Atlas.

**QR codes for venues:** link to `https://sortify-capstone.vercel.app/?group=venue-a` (lower case letters, digits and `-`, up to 32). Each phone that scans it becomes a player tagged `venue-a`, so results can be compared by venue. The tag isn't a secret.

**Vercel settings** (Project → Settings → Environment Variables, then redeploy): `MONGODB_URI` (secret), optional `DB_NAME` (default `sortright`), optional `ALLOWED_ORIGINS` (only for a game served from another website, e.g. the partner app later). Check `https://sortify-capstone.vercel.app/api/health` returns `{"ok":true,...}`.

**Against the real database locally:** put `MONGODB_URI` in a `.env` file (git ignores it), run `npm install`, then `node --env-file=.env scripts/dev-api.mjs`.

**A new database:** create its indexes once with `node --env-file=.env scripts/setup-db.mjs` (the server no longer creates them on every cold start; running it again is harmless).

**Demo data for the leaderboards:** `node --env-file=.env scripts/demo-data.mjs add --yes` adds 15 made-up players with three weeks of Today's sort runs and streaks on the current data version (running it again replaces them). `node --env-file=.env scripts/demo-data.mjs remove --yes` deletes every demo document (they all have `demo: true`); real players are never touched. Without `--yes` it only says what it would do.
