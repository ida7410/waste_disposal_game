// Stars for a level or chapter (SPEC.md 17.6): filled gold when earned, pale outlines
// when not. Drawn as inline SVG; screen readers hear "2 of 3 stars".
import { el } from './dom.js';

const STAR = 'M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.5L12 17.4l-5.9 3.2 1.2-6.5-4.8-4.6 6.6-.9z';

/** `count` (0-3) earned stars at `size` px each. */
export function starsEl(count, size) {
  const svg = [0, 1, 2].map((i) => {
    const earned = i < count;
    const style = earned
      ? 'fill:var(--color-gold);stroke:var(--color-gold-edge)'
      : 'fill:none;stroke:var(--color-star-empty)';
    return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" aria-hidden="true"><path d="${STAR}" style="${style}" stroke-width="1.6" stroke-linejoin="round"/></svg>`;
  }).join('');
  return el('span', { class: 'stars', role: 'img', 'aria-label': `${count} of 3 stars`, html: svg });
}
