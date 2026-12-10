// Run the game AND the API locally, like Vercel does: one address, so the
// game talks to its own /api with no settings to change.
//
//   node scripts/dev-api.mjs --memory          in-memory database (nothing saved), no install needed
//   node --env-file=.env scripts/dev-api.mjs   your real database (needs `npm install`)
//
// Then open http://localhost:8787 (add ?group=test to tag the player).
import { createServer } from 'node:http';
import { readFile } from 'node:fs/promises';
import { extname, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { nodeHandler, defaultDeps } from '../api/_lib/vercel.js';
import { healthRoute, createPlayerRoute, meRoute, bookRoute, resultsRoute, leaderboardRoute } from '../api/_lib/routes.js';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';

const PORT = Number(process.env.PORT ?? 8787);
const ROOT = resolve(fileURLToPath(new URL('..', import.meta.url)));
const memory = process.argv.includes('--memory');

let makeDeps = () => defaultDeps();
if (memory) {
  const db = createMemoryDb();
  await ensureIndexes(db);
  makeDeps = () => ({ ...defaultDeps(), getDb: async () => db });
}

const routes = {
  '/api/health': nodeHandler(healthRoute, { methods: ['GET'] }, makeDeps),
  '/api/players': nodeHandler(createPlayerRoute, { methods: ['POST'] }, makeDeps),
  '/api/players/me': nodeHandler(meRoute, { methods: ['GET', 'PATCH', 'DELETE'] }, makeDeps),
  '/api/players/me/book': nodeHandler(bookRoute, { methods: ['GET'] }, makeDeps),
  '/api/results': nodeHandler(resultsRoute, { methods: ['POST'] }, makeDeps),
  '/api/leaderboard': nodeHandler(leaderboardRoute, { methods: ['GET'] }, makeDeps),
};

const TYPES = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.svg': 'image/svg+xml',
  '.png': 'image/png', '.ico': 'image/x-icon', '.woff2': 'font/woff2',
};

// Game files only: never dotfiles (.env), node_modules, or anything outside the project.
async function serveFile(path, res) {
  let rel;
  try {
    rel = decodeURIComponent(path === '/' ? '/index.html' : path);
  } catch {
    rel = '';
  }
  const file = resolve(ROOT, `.${rel}`);
  const blocked = !rel || !file.startsWith(ROOT + sep) || rel.split('/').some((p) => p.startsWith('.') || p === 'node_modules');
  if (!blocked && TYPES[extname(file)]) {
    try {
      const body = await readFile(file);
      res.setHeader('Content-Type', TYPES[extname(file)]);
      res.setHeader('Cache-Control', 'no-store');
      return res.end(body);
    } catch {
      // fall through to 404
    }
  }
  res.statusCode = 404;
  return res.end('Not found');
}

createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname;
  if (path.startsWith('/api/')) {
    const route = routes[path.replace(/\/+$/, '')];
    if (route) return route(req, res);
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json');
    return res.end(JSON.stringify({ error: { code: 'not_found', message: 'No such route.' } }));
  }
  return serveFile(path, res);
}).listen(PORT, () => {
  console.log(`Sortify (game + API) on http://localhost:${PORT}${memory ? ' with an in-memory database (nothing is saved)' : ''}`);
});
