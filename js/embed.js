// Embed mode (SPEC.md 16.5): `?embed=1` when Sortify runs inside a host app, which entry screen to open, and
// how a message reaches the host. No DOM: the caller passes the window (or a stand-in in tests).
import { hostSetting } from './host.js';

export const ENTRIES = ['home', 'continue', 'today', 'daily'];

/** Reads the address's query: { embed, entry }. An unknown entry is 'home'; outside embed mode it is always 'home'. */
export function embedOptions(search = '') {
  const params = new URLSearchParams(search);
  const embed = params.get('embed') === '1';
  const entry = params.get('entry');
  return { embed, entry: embed && ENTRIES.includes(entry) ? entry : 'home' };
}

/** The origin of an address, or null when it isn't a full http(s) address. */
function originOf(address) {
  try {
    const url = new URL(address);
    return url.protocol === 'https:' || url.protocol === 'http:' ? url.origin : null;
  } catch {
    return null;
  }
}

/**
 * The origin messages go to (16.5): window.Sortify.hostOrigin, then the `hostOrigin` parameter, then the origin of
 * the page that opened the frame (document.referrer). Never '*': with none of these, null (nothing is sent).
 */
export function hostOrigin(win = globalThis.window) {
  const set = hostSetting('hostOrigin', win);
  if (typeof set === 'string' && originOf(set)) return originOf(set);
  const param = new URLSearchParams(win?.location?.search ?? '').get('hostOrigin');
  if (param && originOf(param)) return originOf(param);
  return originOf(win?.document?.referrer ?? '');
}

/** True when the page is inside a frame (another page holds it). */
export function inFrame(win = globalThis.window) {
  try {
    return Boolean(win && win.parent && win.parent !== win);
  } catch {
    return true;
  }
}

/**
 * Sends one event to the host, in the order 16.5 sets: the host's own onEvent hook if it set one, else (embed mode,
 * inside a frame) a postMessage to the parent at the host's origin. Returns how it went: 'hook', 'message' or null.
 */
export function sendToHost(event, { win = globalThis.window, embed = false } = {}) {
  const handler = hostSetting('onEvent', win);
  if (typeof handler === 'function') {
    try {
      handler(event);
      return 'hook';
    } catch (e) {
      console.warn('Sortify: onEvent handler threw an error.', e);
      return null;
    }
  }
  if (!embed || !inFrame(win)) return null;
  const origin = hostOrigin(win);
  if (!origin) return null;
  try {
    win.parent.postMessage({ source: 'sortify', ...event }, origin);
    return 'message';
  } catch {
    return null;
  }
}
