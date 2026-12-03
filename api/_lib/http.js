// HTTP plumbing shared by every route (SPEC.md 14.9): error format, CORS,
// method checks, body limits, and turning thrown ApiErrors into responses.
// Pure: a route is `async (req, deps) => ({ status, headers, body })`, so tests
// call it directly with a fake db and no network.

export const MAX_BODY_BYTES = 32 * 1024;

/** Throw this from a route to answer with a specific status and error code. */
export class ApiError extends Error {
  constructor(status, code, message) {
    super(message);
    this.status = status;
    this.code = code;
  }
}

export function errorBody(code, message) {
  return { error: { code, message } };
}

export function json(status, body, headers = {}) {
  return { status, headers, body };
}

/**
 * True when the page calling us was served from this same website (e.g. the
 * game on wastedisposalgame.vercel.app calling its own /api). Browsers still
 * send Origin on some same-site requests, so this must not need listing.
 */
export function isSameSite(origin, headers) {
  const host = String(headers?.['x-forwarded-host'] ?? headers?.host ?? '').split(',')[0].trim();
  if (!host) return false;
  try {
    return new URL(origin).host === host;
  } catch {
    return false;
  }
}

function withHeaders(res, headers) {
  return { ...res, headers: { ...headers, ...res.headers } };
}

/** Removes things that must never reach a log: connection strings and tokens. */
export function redact(text) {
  return String(text)
    .replace(/mongodb(\+srv)?:\/\/[^\s"']+/gi, 'mongodb://[redacted]')
    .replace(/Bearer\s+[A-Za-z0-9._~+/=-]+/gi, 'Bearer [redacted]');
}

/**
 * Run a route with CORS, method and body checks.
 * req: { method, headers (lower-case keys), body, bodyError?, bodyTooLarge?, ip }
 * deps: { config: { allowedOrigins }, getDb, now, log }
 */
export async function handle(route, req, deps, { methods }) {
  const origin = req.headers?.origin;
  let cors = {};
  if (origin) {
    // Browsers send Origin on cross-site calls; only listed origins (and the
    // API's own website) get through.
    if (!deps.config.allowedOrigins.includes(origin) && !isSameSite(origin, req.headers)) {
      return json(403, errorBody('cors_forbidden', 'This origin is not allowed.'));
    }
    cors = { 'Access-Control-Allow-Origin': origin, Vary: 'Origin' };
  }

  if (req.method === 'OPTIONS') {
    return {
      status: 204,
      headers: {
        ...cors,
        'Access-Control-Allow-Methods': [...methods, 'OPTIONS'].join(', '),
        'Access-Control-Allow-Headers': 'Authorization, Content-Type',
        'Access-Control-Max-Age': '600',
      },
      body: null,
    };
  }
  if (!methods.includes(req.method)) {
    return withHeaders(json(405, errorBody('method_not_allowed', `Use ${methods.join(' or ')}.`), { Allow: methods.join(', ') }), cors);
  }
  if (req.bodyTooLarge) return withHeaders(json(413, errorBody('body_too_large', 'Request body is too large.')), cors);
  if (req.bodyError) return withHeaders(json(400, errorBody('invalid_json', 'Request body is not valid JSON.')), cors);

  try {
    return withHeaders(await route(req, deps), cors);
  } catch (e) {
    if (e instanceof ApiError) return withHeaders(json(e.status, errorBody(e.code, e.message)), cors);
    deps.log?.(redact(`api error: ${e?.name ?? 'Error'}: ${e?.message ?? e}`));
    return withHeaders(json(500, errorBody('internal', 'Something went wrong.')), cors);
  }
}
