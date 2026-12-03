// Where the SortRight API lives (SPEC.md 14.2). No DOM.
// '' = offline only: online features are hidden and no requests are made.
// The same address works whether the game is served from Vercel itself or
// from GitHub Pages (listed in the API's ALLOWED_ORIGINS).
export const API_URL = 'https://wastedisposalgame.vercel.app';

/**
 * The API base URL to use, without a trailing slash:
 * 1. window.SortRight.apiUrl, set by a host page or app;
 * 2. localStorage 'sortright.apiUrl', a developer override for testing
 *    against `node scripts/dev-api.mjs` (set it in the browser console);
 * 3. API_URL above.
 */
export function apiUrl(host = globalThis.window, store = safeStore()) {
  let fromStore = '';
  try {
    fromStore = store?.getItem('sortright.apiUrl') ?? '';
  } catch {
    fromStore = '';
  }
  const url = host?.SortRight?.apiUrl ?? (fromStore || API_URL);
  return String(url ?? '').trim().replace(/\/+$/, '');
}

function safeStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}
