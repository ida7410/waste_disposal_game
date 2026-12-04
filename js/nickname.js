// Nickname format (SPEC.md 14.4), shared by the profile screen and the API. No DOM.
// The blocked-words check stays on the server only (api/_lib/nickname.js).

export const NICKNAME_FORMAT = /^[A-Za-z0-9 _-]{3,16}$/;
export const NICKNAME_FORMAT_MESSAGE = 'Use 3 to 16 letters, numbers, spaces, _ or -.';

/** The trimmed nickname, or null for blank (which clears it). */
export function trimNickname(raw) {
  const name = String(raw ?? '').trim();
  return name === '' ? null : name;
}

/** True if a trimmed, non-blank nickname has the right length and characters. */
export function nicknameFormatOk(name) {
  return NICKNAME_FORMAT.test(name);
}
