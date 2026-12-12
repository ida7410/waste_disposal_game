// Which levels count as cleared, the step's recommended level and stars
// (SPEC.md 17.5, 17.6). No DOM. Accuracy is the best result kept on the device.

/** A level or chapter is cleared at 70% (the same mark as before, SPEC.md 7.3). */
export const CLEARED_ACCURACY = 0.7;

export const isCleared = (best) => typeof best === 'number' && best >= CLEARED_ACCURACY;

/** 0-3 stars: 70% = 1, 85% = 2, 100% = 3 (SPEC.md 17.6). */
export function starsFor(best) {
  if (typeof best !== 'number' || best < CLEARED_ACCURACY) return 0;
  if (best >= 1) return 3;
  if (best >= 0.85) return 2;
  return 1;
}

/**
 * The level to play next in a step: the first one without 2 stars yet, or null once every level has 2 stars.
 * `levels` is [{ level }] in order; `bestOf(level)` gives the best accuracy.
 */
export function recommendedLevel(levels, bestOf) {
  // The recommendation moves on at 2 stars (85%), not at "cleared" (70%) (round 13).
  return levels.find((l) => starsFor(bestOf(l.level)) < 2)?.level ?? null;
}
