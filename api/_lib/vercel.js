// Wires a pure route (routes.js) to a Node request/response: Vercel functions
// and scripts/dev-api.mjs both use this, so they behave the same.
import { handle, MAX_BODY_BYTES, redact } from './http.js';
import { readConfig } from './config.js';
import { getDb } from './db.js';

export function defaultDeps(env = process.env) {
  const config = readConfig(env);
  return {
    config,
    getDb: () => getDb(config),
    now: () => new Date(),
    log: (msg) => console.error(redact(msg)),
  };
}

/** Wrap a route as a Node/Vercel handler. `deps` can be swapped (dev server, tests). */
export function nodeHandler(route, { methods }, makeDeps = defaultDeps) {
  return async (req, res) => {
    const request = await toRequest(req);
    const out = await handle(route, request, makeDeps(), { methods });
    for (const [k, v] of Object.entries(out.headers ?? {})) res.setHeader(k, v);
    res.setHeader('Cache-Control', 'no-store');
    if (out.body != null) res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.statusCode = out.status;
    res.end(out.body == null ? '' : JSON.stringify(out.body));
  };
}

async function toRequest(req) {
  const headers = Object.fromEntries(Object.entries(req.headers ?? {}).map(([k, v]) => [k.toLowerCase(), v]));
  const forwarded = String(headers['x-forwarded-for'] ?? '').split(',')[0].trim();
  const query = Object.fromEntries(new URL(req.url ?? '/', 'http://localhost').searchParams);
  const base = { method: req.method, headers, query, ip: forwarded || req.socket?.remoteAddress || null };
  if (req.method === 'GET' || req.method === 'OPTIONS' || req.method === 'HEAD') return { ...base, body: null };

  // Vercel parses JSON bodies itself (a getter that throws on bad JSON);
  // a plain Node server leaves the stream for us to read.
  if ('body' in req) {
    try {
      const body = req.body ?? null;
      const size = body == null ? 0 : Buffer.byteLength(typeof body === 'string' ? body : JSON.stringify(body));
      return size > MAX_BODY_BYTES ? { ...base, bodyTooLarge: true } : { ...base, body };
    } catch {
      return { ...base, bodyError: true };
    }
  }
  return readStream(req, base);
}

async function readStream(req, base) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) return { ...base, bodyTooLarge: true };
    chunks.push(chunk);
  }
  const text = Buffer.concat(chunks).toString('utf8');
  if (!text) return { ...base, body: null };
  try {
    return { ...base, body: JSON.parse(text) };
  } catch {
    return { ...base, bodyError: true };
  }
}
