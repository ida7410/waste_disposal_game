// Optional host hook (SPEC.md 10): window.Sortify.onEvent({ type, ... }).
// Events: level_start, item_result, level_end. Never include personal data.
import { hostSetting } from './host.js';

export function emit(type, payload = {}, host = globalThis.window) {
  const handler = hostSetting('onEvent', host);
  if (typeof handler !== 'function') return false;
  try {
    handler({ type, ...payload });
    return true;
  } catch (e) {
    console.warn('Sortify: onEvent handler threw an error.', e);
    return false;
  }
}
