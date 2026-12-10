// The ONLY module that calls the SortRight API (SPEC.md 14.1, 14.4, 14.5). No DOM.
// Offline first: every call has a timeout and never throws; the game carries on.
// Player storage: localStorage 'sortright.player.v1' = { playerId, token }.
import { apiUrl } from './config.js';
import { cleanGroup } from './group.js';

const PLAYER_KEY = 'sortright.player.v1';
const TIMEOUT_MS = 8000;
// Saving a result: one try, then up to two retries after these waits, in memory only.
export const RETRY_DELAYS_MS = [1500, 4000];

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** A run id (UUID). crypto.randomUUID needs a secure page; fall back otherwise. */
export function newRunId() {
  try {
    if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  } catch {
    // Not a secure context: build one below.
  }
  const b = new Uint8Array(16);
  globalThis.crypto.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40;
  b[8] = (b[8] & 0x3f) | 0x80;
  const h = [...b].map((x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}

/**
 * opts (all optional, for tests): { baseUrl, fetchFn, store, host, timeoutMs, retryDelaysMs, wait }.
 * baseUrl null means no online features: nothing is ever requested.
 */
export function createOnline(opts = {}) {
  const host = 'host' in opts ? opts.host : globalThis.window;
  const store = 'store' in opts ? opts.store : defaultStore();
  const baseUrl = 'baseUrl' in opts ? opts.baseUrl : apiUrl(host);
  const fetchFn = opts.fetchFn ?? globalThis.fetch?.bind(globalThis);
  const timeoutMs = opts.timeoutMs ?? TIMEOUT_MS;
  const retryDelays = opts.retryDelaysMs ?? RETRY_DELAYS_MS;
  const wait = opts.wait ?? ((ms) => new Promise((r) => setTimeout(r, ms)));
  const enabled = baseUrl !== null && Boolean(fetchFn);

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
    } catch {
      // Storage blocked: this visit still works, the next one gets a new player.
    }
  }

  function clearPlayer() {
    made = null;
    try {
      store?.removeItem(PLAYER_KEY);
    } catch {
      // Storage blocked: nothing to clear.
    }
  }

  /** One request. Never throws. reason: 'disabled' | 'timeout' | 'offline' | 'http'. */
  async function request(path, { method = 'GET', body, token } = {}) {
    if (!enabled) return { ok: false, reason: 'disabled' };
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

  /**
   * This device's anonymous player, made the first time the game opens
   * (e.g. from a venue's QR code). `group` is the QR link's tag, if any;
   * it is only sent when the player is created.
   */
  // A player being made right now: callers at the same moment share it, so only one is made.
  let creating = null;
  let made = null; // Kept for this visit too, in case storage is blocked.
  let lastGroup = null; // The QR link's tag, reused if the player has to be made again.

  async function ensurePlayer({ group = lastGroup } = {}) {
    if (!enabled) return { ok: false, reason: 'disabled' };
    lastGroup = group;
    const existing = loadPlayer() ?? made;
    if (existing) return { ok: true, player: existing, created: false };
    creating ??= (async () => {
      const res = await request('/api/players', { method: 'POST', body: { group: cleanGroup(group) } });
      if (!res.ok || !res.data?.playerId || !res.data?.token) return { ok: false, reason: res.reason };
      made = { playerId: res.data.playerId, token: res.data.token };
      savePlayer(made);
      return { ok: true, player: made, created: true };
    })().finally(() => { creating = null; });
    return creating;
  }

  // Worth another try: no connection, a timeout, a server error or a rate limit.
  const retryable = (res) => res.reason === 'offline' || res.reason === 'timeout'
    || (res.reason === 'http' && (res.status >= 500 || res.status === 429));

  /**
   * A request as this device's player. If the server no longer knows the
   * token (the player was deleted, or the database was reset), forget it,
   * make one fresh player and try once more.
   */
  async function asPlayer(path, init = {}) {
    let p = await ensurePlayer();
    if (!p.ok) return { ok: false, reason: p.reason ?? 'offline' };
    let res = await request(path, { ...init, token: p.player.token });
    if (res.reason === 'http' && res.status === 401) {
      clearPlayer();
      p = await ensurePlayer();
      if (!p.ok) return { ok: false, reason: p.reason ?? 'offline' };
      res = await request(path, { ...init, token: p.player.token });
    }
    return res;
  }

  const sendOnce = (body) => asPlayer('/api/results', { method: 'POST', body });

  return {
    enabled,
    loadPlayer,
    ensurePlayer,

    /** GET /api/players/me/book (SPEC.md 14.9, 17.7): the sorting book, rebuilt on the server. */
    async book() {
      const p = loadPlayer();
      if (!p) return { ok: false, reason: 'no_player' };
      const res = await request('/api/players/me/book', { token: p.token });
      return res.ok ? { ok: true, book: res.data?.book } : res;
    },

    /** GET /api/players/me with this device's player (made if needed). */
    me: () => asPlayer('/api/players/me'),

    /** PATCH /api/players/me: set the nickname, or clear it with null (SPEC.md 14.4). */
    setNickname: (nickname) => asPlayer('/api/players/me', { method: 'PATCH', body: { nickname } }),

    /**
     * DELETE /api/players/me (SPEC.md 14.8). Forgets the player here only once
     * the server has deleted it (or no longer knows the token), so a failed
     * try can be repeated. Clearing the rest of this device is the caller's job.
     */
    async deleteMe() {
      if (!enabled) return { ok: false, reason: 'disabled' };
      const p = loadPlayer() ?? made;
      if (!p) return { ok: true };
      const res = await request('/api/players/me', { method: 'DELETE', token: p.token });
      if (res.ok || res.status === 401) {
        clearPlayer();
        return { ok: true };
      }
      return res;
    },

    /**
     * GET /api/leaderboard (SPEC.md 14.7): board 'score' (period week|all) or 'streaks'.
     * Makes no player: a stored token only adds "me".
     * { ok: true, data: { board, period, entries, me } } | { ok: false, reason }.
     */
    leaderboard({ board = 'score', period = 'week', limit = 20 } = {}) {
      if (!enabled) return Promise.resolve({ ok: false, reason: 'disabled' });
      const query = new URLSearchParams({ board, period, limit: String(limit) });
      return request(`/api/leaderboard?${query}`, { token: loadPlayer()?.token });
    },

    /**
     * Send a finished level (SPEC.md 14.5). Never throws and is never awaited
     * by the game. Retries a couple of times in memory, then gives up:
     * { ok: true, data } | { ok: false, code? } | { ok: false, reason: 'disabled' }.
     */
    async submitRun(body) {
      if (!enabled) return { ok: false, reason: 'disabled' };
      let res = await sendOnce(body);
      for (const delay of retryDelays) {
        if (res.ok || !retryable(res)) break;
        await wait(delay);
        res = await sendOnce(body);
      }
      return res.ok ? { ok: true, data: res.data } : { ok: false, code: res.data?.error?.code ?? res.reason };
    },
  };
}
