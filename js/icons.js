// Icons drawn in code (SPEC.md 16.3). Points always use the sparkle, in gold: never a $,
// a ¢ or a leaf (the Green Bin's icon). DOM-free: they are SVG strings.
const SPARKLE = 'M12 3.5l2 6.5 6.5 2-6.5 2-2 6.5-2-6.5-6.5-2 6.5-2z';

const FLAME = 'M12 2c1 4 5 5.5 5 11a5 5 0 0 1-10 0c0-2.5 1.2-4 2.5-5 .2 2 1 3 2 3.2C11 8 11 5 12 2z';

/** The streak flame, currentColor. */
export function flameSvg(size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${FLAME}" fill="currentColor"/></svg>`;
}

/** The sparkle glyph, currentColor. */
export function sparkleSvg(size = 16) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${SPARKLE}" fill="currentColor"/></svg>`;
}

/** The points coin: a gold disc with the sparkle in on-gold. */
export function pointsCoinSvg(size = 24) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><circle cx="12" cy="12" r="11" fill="var(--color-gold)" stroke="var(--color-gold-shadow)" stroke-width="1.2"/><path d="${SPARKLE}" fill="var(--color-on-gold)" transform="translate(12 12) scale(.62) translate(-12 -12)"/></svg>`;
}

const FLAG = 'M5 21V4M5 4h11l-2 4 2 4H5';

/** A small flag (the "Start Here" chip), currentColor. */
export function flagSvg(size = 12) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="${FLAG}" fill="none" stroke="currentColor" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round"/></svg>`;
}

/** A cross (a mark that was not right), currentColor. */
export function crossSvg(size = 20) {
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2.8" stroke-linecap="round"/></svg>`;
}
