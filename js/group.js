// Optional group tag from a QR link, e.g. ?group=venue-a (SPEC.md 14.4).
// Not a secret: it only says where a player came from (a venue, a class).
// No DOM; shared by the game (js/online.js) and the API (api/_lib/players.js).

const GROUP_PATTERN = /^[a-z0-9][a-z0-9-]{0,31}$/;

/** A clean group tag (lower case, 1-32 of a-z, 0-9, -), or null. */
export function cleanGroup(raw) {
  if (typeof raw !== 'string') return null;
  const g = raw.trim().toLowerCase();
  return GROUP_PATTERN.test(g) ? g : null;
}

/** The group from a page's query string ('?group=venue-a&x=1'), or null. */
export function groupFromSearch(search) {
  try {
    return cleanGroup(new URLSearchParams(search ?? '').get('group'));
  } catch {
    return null;
  }
}
