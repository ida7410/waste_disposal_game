// Events for the host (SPEC.md 10, 16.5): window.Sortify.onEvent({ type, ... }), or in embed mode a postMessage to
// the host page (js/embed.js). Events: level_start, item_result, level_end, and in embed mode ready, resize, close,
// open-full, daily_answer. Never include personal data.
import { embedOptions, sendToHost } from './embed.js';

export function emit(type, payload = {}, host = globalThis.window) {
  const { embed } = embedOptions(host?.location?.search ?? '');
  return sendToHost({ type, ...payload }, { win: host, embed }) !== null;
}
