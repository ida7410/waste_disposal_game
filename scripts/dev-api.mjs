// Run the API locally with the same handlers Vercel uses.
//
//   node scripts/dev-api.mjs --memory     in-memory database (nothing saved), no install needed;
//                                          creates "Tester A" and prints its access code
//   node scripts/dev-api.mjs               real database: needs MONGODB_URI and `npm install`
//
// Listens on http://localhost:8787. Point the game at it from the browser console:
//   localStorage.setItem('sortright.apiUrl', 'http://localhost:8787')   (then reload)
// or have the host page set window.SortRight = { apiUrl: 'http://localhost:8787' }.
import { createServer } from 'node:http';
import { nodeHandler, defaultDeps } from '../api/_lib/vercel.js';
import { healthRoute, createPlayerRoute, meRoute, resultsRoute } from '../api/_lib/routes.js';
import { createMemoryDb } from '../api/_lib/memory-db.js';
import { ensureIndexes } from '../api/_lib/db.js';
import { createTestPlayer } from '../api/_lib/players.js';

const PORT = Number(process.env.PORT ?? 8787);
const memory = process.argv.includes('--memory');
const DEV_ORIGINS = 'http://localhost:8000,http://127.0.0.1:8000,http://localhost:8765';

const env = { ...process.env, ALLOWED_ORIGINS: process.env.ALLOWED_ORIGINS ?? DEV_ORIGINS };
let makeDeps = () => defaultDeps(env);

if (memory) {
  const db = createMemoryDb();
  await ensureIndexes(db);
  const { token } = await createTestPlayer(db, { label: 'Tester A', now: new Date() });
  makeDeps = () => ({ ...defaultDeps(env), getDb: async () => db });
  console.log('In-memory database (nothing is saved when this stops).');
  console.log(`Test account "Tester A", access code: ${token}`);
}

const routes = {
  '/api/health': nodeHandler(healthRoute, { methods: ['GET'] }, makeDeps),
  '/api/players': nodeHandler(createPlayerRoute, { methods: ['POST'] }, makeDeps),
  '/api/players/me': nodeHandler(meRoute, { methods: ['GET'] }, makeDeps),
  '/api/results': nodeHandler(resultsRoute, { methods: ['POST'] }, makeDeps),
};

createServer((req, res) => {
  const path = new URL(req.url, 'http://localhost').pathname.replace(/\/+$/, '');
  const route = routes[path];
  if (route) return route(req, res);
  res.statusCode = 404;
  res.setHeader('Content-Type', 'application/json');
  res.end(JSON.stringify({ error: { code: 'not_found', message: 'No such route.' } }));
}).listen(PORT, () => {
  console.log(`SortRight API on http://localhost:${PORT} (allowed origins: ${env.ALLOWED_ORIGINS})`);
});
