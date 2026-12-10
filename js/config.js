// Where the Sortify API lives (SPEC.md 14.2). No DOM.
// '' = this same website (the game and /api are both served by Vercel).
import { hostSetting } from './host.js';

export const API_URL = '';

/**
 * The API base to use, without a trailing slash, or null for "no online features":
 * a host page or app can set window.Sortify.apiUrl (or the older window.SortRight.apiUrl) to another address
 * (e.g. a partner app's WebView), or to null to switch online features off.
 */
export function apiUrl(host = globalThis.window) {
  const set = hostSetting('apiUrl', host);
  const url = set === undefined ? API_URL : set;
  if (url === null || url === false) return null;
  return String(url ?? '').trim().replace(/\/+$/, '');
}
