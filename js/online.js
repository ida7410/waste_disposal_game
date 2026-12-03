// The ONLY module that calls the SortRight API (SPEC.md 14.1, 14.4). No DOM.
// Offline first: every call has a timeout and never throws; callers get
// { ok, status, data } or { ok: false, reason } and the game carries on.
// Player storage: localStorage 'sortright.player.v1' = { playerId, token }.
import { apiUrl } from './config.js';

const PLAYER_KEY = 'sortright.player.v1';
export const TIMEOUT_MS = 8000;

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/**
 * The access code from a sign-in link (`…/#signin=<code>`, SPEC.md 14.4), or null.
 * Codes only ever travel in the `#` part, which browsers never send to servers.
 */
export function signInCodeFromHash(hash) {
  const m = /^#signin=([A-Za-z0-9_-]{20,200})$/.exec(String(hash ?? ''));
  return m ? m[1] : null;
}

/**
 * opts (all optional, for tests): { baseUrl, fetchFn, store, host, timeoutMs }.
 * With no base URL, `enabled` is false and nothing is ever requested.
 */
export function createOnline(opts = {}) {
  const host = 'host' in opts ? opts.host : globalThis.window;
  const store = 'store' in opts ? opts.store : defaultStore();
  const baseUrl = opts.baseUrl ?? apiUrl(host, store);
  const fetchFn = opts.fetchFn ?? globalThis.fetch?.bind(globalThis);
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;

  function loadPlayer() {
    try {
      const p = JSON.parse(store?.getItem(PLAYER_KEY) ?? 'null');
      return p && typeof p.playerId === 'string' && typeof p.token === 'string' ? p : null;
    } catch {
      return null;
    }
  }

  function savePlayer(p) {
    try {
      store?.setItem(PLAYER_KEY, JSON.stringify({ playerId: p.playerId, token: p.token }));
      return true;
    } catch {
      return false;
    }
  }

  function clearPlayer() {
    try {
      store?.removeItem(PLAYER_KEY);
    } catch {
      // Storage blocked: nothing to clear.
    }
  }

  /** One request. Never throws. reason: 'disabled' | 'timeout' | 'offline' | 'http'. */
  async function request(path, { method = 'GET', body, token } = {}) {
    if (!baseUrl || !fetchFn) return { ok: false, reason: 'disabled' };
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const headers = {};
      if (body !== undefined) headers['Content-Type'] = 'application/json';
      if (token) headers.Authorization = `Bearer ${token}`;
      const res = await fetchFn(`${baseUrl}${path}`, {
        method, headers, body: body === undefined ? undefined : JSON.stringify(body), signal: controller.signal,
      });
      let data = null;
      try {
        data = await res.json();
      } catch {
        data = null;
      }
      return res.ok ? { ok: true, status: res.status, data } : { ok: false, reason: 'http', status: res.status, data };
    } catch {
      return { ok: false, reason: controller.signal.aborted ? 'timeout' : 'offline' };
    } finally {
      clearTimeout(timer);
    }
  }

  /** The host app signs players in itself (SPEC.md 14.4, way 3; built in O6). */
  const hostSignIn = () => Boolean(host?.SortRight?.hostToken);

  return {
    enabled: Boolean(baseUrl),
    /** Test accounts are hidden when the host app signs players in. */
    testAccountsAvailable: Boolean(baseUrl) && !hostSignIn(),
    loadPlayer,
    clearPlayer,
    request,
    health: () => request('/api/health'),

    /** GET /api/players/me with the stored token. */
    async me() {
      const p = loadPlayer();
      if (!p) return { ok: false, reason: 'no_player' };
      return request('/api/players/me', { token: p.token });
    },

    /**
     * Sign in with a test access code (SPEC.md 14.4, way 2): check it with
     * GET /me, and only save it if the server knows it.
     * reason on failure: 'invalid' (wrong code) | 'offline' | 'timeout' | 'disabled' | 'http'.
     */
    async signInWithCode(code) {
      const token = String(code ?? '').trim();
      if (!/^[A-Za-z0-9_-]{20,200}$/.test(token)) return { ok: false, reason: 'invalid' };
      const res = await request('/api/players/me', { token });
      if (res.ok && res.data?.playerId) {
        savePlayer({ playerId: res.data.playerId, token });
        return { ok: true, me: res.data };
      }
      if (res.reason === 'http' && res.status === 401) return { ok: false, reason: 'invalid' };
      return { ok: false, reason: res.reason };
    },

    signOut() {
      clearPlayer();
    },

    /**
     * After a finished level: make an anonymous player if there isn't one yet
     * (SPEC.md 14.4, way 1). Not when the host signs players in. Never awaited
     * before showing a result.
     */
    async ensurePlayer() {
      if (!baseUrl || hostSignIn()) return { ok: false, reason: 'disabled' };
      const existing = loadPlayer();
      if (existing) return { ok: true, player: existing, created: false };
      const res = await request('/api/players', { method: 'POST', body: {} });
      if (!res.ok || !res.data?.playerId || !res.data?.token) return { ok: false, reason: res.reason };
      savePlayer(res.data);
      return { ok: true, player: res.data, created: true };
    },
  };
}
