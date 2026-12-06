export const COLORS = {
  background: '#050811',
  grid: 'rgba(28, 51, 84, 0.35)',
  cyan: '#00e5ff',
  cyanSoft: 'rgba(0, 229, 255, 0.25)',
  green: '#22c55e',
  danger: '#ef4444',
  text: '#e2ecf7',
  muted: '#7f97b8',
};

/**
 * Clamp a numeric value within [min, max].
 * @param {number} value
 * @param {number} min
 * @param {number} max
 * @returns {number}
 */
export function clamp(value, min, max) {
  return Math.max(min, Math.min(max, value));
}

/**
 * Linearly interpolate between a and b by t in [0, 1].
 * @param {number} a
 * @param {number} b
 * @param {number} t
 * @returns {number}
 */
export function lerp(a, b, t) {
  return a + (b - a) * t;
}

/**
 * Euclidean distance between two 2D points.
 * @param {number} x1
 * @param {number} y1
 * @param {number} x2
 * @param {number} y2
 * @returns {number}
 */
export function distance(x1, y1, x2, y2) {
  return Math.hypot(x2 - x1, y2 - y1);
}

let idSequence = 0;

/**
 * Generate a collision-free local identifier with a given prefix.
 * @param {string} [prefix='id']
 * @returns {string}
 */
export function createId(prefix = 'id') {
  idSequence += 1;
  return `${prefix}-${idSequence}`;
}
