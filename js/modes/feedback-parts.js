// The parts of a feedback card, minus the empty ones (null, undefined, false). DOM-free so tests can
// check it: a null child reaches replaceChildren as the text "null" (U3 polish bug).
export function cardParts(parts) {
  return parts.filter((p) => p !== null && p !== undefined && p !== false);
}
