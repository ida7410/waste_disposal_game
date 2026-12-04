// Nickname rules (SPEC.md 14.4). Checked on the server only.
// 3-16 characters: letters, digits, space, _ and -; trimmed; not unique.
// Blocked words are matched ignoring case, spaces, _ and -, and common
// number-for-letter swaps, so "F u_c-k" and "sh1t" are caught too.
import { ApiError } from './http.js';
import { trimNickname, nicknameFormatOk, NICKNAME_FORMAT_MESSAGE } from '../../js/nickname.js';

// A starting list for the prototype; the team should review and extend it.
// Kept to words that are offensive in any context, so real names still work
// (e.g. "dick" and "cock" are left out: Dickson, Hancock, Cockburn).
const BLOCKED = [
  'fuck', 'shit', 'bitch', 'cunt', 'asshole', 'bastard', 'pussy',
  'whore', 'slut', 'nigger', 'nigga', 'faggot', 'retard', 'nazi', 'hitler', 'rapist',
  'porn', 'penis', 'vagina', 'wank', 'twat', 'bollocks',
];

const SWAPS = { 0: 'o', 1: 'i', 3: 'e', 4: 'a', 5: 's', 7: 't', 8: 'b', 9: 'g' };

/** Lower case, no spaces/_/-, digits read as the letters they stand for. */
function squash(text) {
  return text.toLowerCase().replace(/[\s_-]/g, '').replace(/[0-9]/g, (d) => SWAPS[d] ?? d);
}

export function hasBlockedWord(text) {
  const s = squash(text);
  return BLOCKED.some((w) => s.includes(w));
}

/**
 * The nickname to store: a clean string, or null to clear it.
 * Throws 400 invalid_nickname with a message a player can act on.
 */
export function checkNickname(raw) {
  if (raw === null || raw === undefined) return null;
  if (typeof raw !== 'string') throw new ApiError(400, 'invalid_nickname', 'Nickname must be text.');
  const name = trimNickname(raw);
  if (name === null) return null;
  if (!nicknameFormatOk(name)) throw new ApiError(400, 'invalid_nickname', NICKNAME_FORMAT_MESSAGE);
  if (hasBlockedWord(name)) throw new ApiError(400, 'invalid_nickname', 'Please choose a different nickname.');
  return name;
}
