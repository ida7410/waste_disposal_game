// Which levels count as cleared, the step's recommended level, stars and tips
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
 * The level to play next in a step: the first one not cleared yet, or null once
 * every level is cleared. `levels` is [{ level }] in order; `bestOf(level)` gives the best accuracy.
 */
export function recommendedLevel(levels, bestOf) {
  return levels.find((l) => !isCleared(bestOf(l.level)))?.level ?? null;
}

/**
 * The tip for a level: name the recommended level, on the levels after it only.
 * Returns the recommended level's name, or null (no tip for it, or the step is fully cleared).
 */
export function tipFor(levels, level, bestOf) {
  const rec = recommendedLevel(levels, bestOf);
  if (rec === null) return null;
  const recIndex = levels.findIndex((l) => l.level === rec);
  const index = levels.findIndex((l) => l.level === level);
  // Only the row right after the recommended one (proposals-3.html, frame 1).
  if (index !== recIndex + 1) return null;
  return levels[recIndex].name;
}
