# SortRight (prototype)

A web game that teaches Toronto waste sorting by acting out the real steps: pour it out, scrape it, put the lid on, then pick the bin.

- `SPEC.md`: what to build
- `AGENTS.md`: how to build it (for people and AI coding agents)
- `data/items.json`: all items, bins, sorting questions and answers

## Run locally
```
python3 -m http.server 8000   # on Windows: python -m http.server 8000
```
Then open http://localhost:8000. (Opening `index.html` directly won't load the JSON.)

## Tests (Node 22+)
```
node --test "tests/*.test.mjs"
node scripts/validate.mjs
```

## Deploy
Push to GitHub, then Settings → Pages → deploy from the `main` branch, root folder.

## Adding or editing items
All answers live in `data/items.json`. Rules were checked on 2026-11-26 against City of Toronto and Circular Materials guidance.

1. Look the item up in Toronto's Waste Wizard (toronto.ca/WasteWizard).
2. Add it to `data/items.json` on a new branch (GitHub's web editor works).
3. Run `node scripts/validate.mjs` (or let GitHub run it on your pull request).
4. Open a pull request, fill in the checklist, and have a teammate review it.

Merging to `main` updates the live site.

Item fields: `id` (lowercase-with-dashes), `name`, `level` (1-4), `bin`, `exitNode` (the leaf of the question tree it ends at), `reason` (one sentence), `start` (e.g. `{"liquid": true}`), `steps` (e.g. `["pour", "lid"]`). See SPEC.md section 8.

## Using a different data source
A host app can serve the same JSON from its own server by setting `window.SortRight = { dataUrl: "https://..." }` before the game loads. If that URL fails, the game uses the bundled file.

## Online features (API)
The game works fully offline. Online features (test accounts now; server streak and leaderboards later) use the API in `/api`, deployed on Vercel with MongoDB Atlas (SPEC.md section 14). The game itself is served from both GitHub Pages and Vercel; testers use **https://wastedisposalgame.vercel.app**.

**Giving someone a test account** (needs `npm install` and `MONGODB_URI` in a `.env` file, which git ignores):
```
node --env-file=.env scripts/create-test-player.mjs "Tester A"     # prints a sign-in link + code, once
node --env-file=.env scripts/create-test-player.mjs --list
node --env-file=.env scripts/create-test-player.mjs --revoke "Tester A"
```
Send the tester the **sign-in link** privately. Opening it signs them in; that's all they need to do. Anyone with the link can play as that tester, so revoke it if it's shared by mistake.

**Vercel settings** (Project → Settings → Environment Variables, then redeploy): `MONGODB_URI`, `ALLOWED_ORIGINS` (`https://ida7410.github.io,http://localhost:8000`), optional `DB_NAME`. Check `https://wastedisposalgame.vercel.app/api/health` returns `{"ok":true,...}`.

**Developing against a local API** (no database needed):
```
node scripts/dev-api.mjs --memory     # API on http://localhost:8787, prints a "Tester A" code
python -m http.server 8000            # the game, in another terminal
```
In the browser console on http://localhost:8000: `localStorage.setItem('sortright.apiUrl', 'http://localhost:8787')`, then reload. Remove the key to use the Vercel API again. `node --env-file=.env scripts/dev-api.mjs` does the same against Atlas.
