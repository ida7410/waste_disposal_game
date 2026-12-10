// The privacy note (SPEC.md 14.8) and clearing this device's data. No DOM.
// Nothing goes online, and no player is made, until the player taps OK on the note.
// If storage is blocked, OK still counts for this visit.

export const PRIVACY_KEY = 'sortright.privacy.v1';

export const PRIVACY_NOTE = 'We save a random player ID, which QR code you came from, if any (like a poster at an event), '
  + 'the nickname you choose (optional), and your answers. No email or real name. '
  + 'Don’t use your real name as a nickname.';

function defaultStore() {
  try {
    return globalThis.localStorage ?? null;
  } catch {
    return null;
  }
}

/** { given(), give() }: whether the player has said OK to saving results online. */
export function createConsent(store = defaultStore()) {
  let given = false;
  try {
    given = store?.getItem(PRIVACY_KEY) === 'ok';
  } catch {
    given = false;
  }
  return {
    given: () => given,
    give() {
      given = true;
      try {
        store?.setItem(PRIVACY_KEY, 'ok');
      } catch {
        // Storage blocked: OK holds for this visit only.
      }
    },
  };
}

/** Remove every 'sortright.*' key (player, progress, privacy OK) from this device. */
export function clearLocalData(store = defaultStore()) {
  try {
    const keys = [];
    for (let i = 0; i < store.length; i += 1) {
      const k = store.key(i);
      if (k?.startsWith('sortright.')) keys.push(k);
    }
    for (const k of keys) store.removeItem(k);
  } catch {
    // Storage blocked: nothing was saved here.
  }
}
