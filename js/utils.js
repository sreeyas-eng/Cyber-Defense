export const COLORS = Object.freeze({
  background: '#040814',
  backgroundDeep: '#02050d',
  backgroundMid: '#08152e',
  grid: 'rgba(30, 64, 118, 0.28)',
  gridMajor: 'rgba(56, 189, 248, 0.16)',
  circuit: 'rgba(14, 165, 233, 0.18)',
  circuitBright: 'rgba(0, 229, 255, 0.34)',
  cyan: '#00e5ff',
  electricBlue: '#2563eb',
  electricBlueBright: '#38bdf8',
  cyanSoft: 'rgba(0, 229, 255, 0.26)',
  green: '#22c55e',
  amber: '#f59e0b',
  danger: '#ff3b5c',
  dangerSoft: 'rgba(255, 59, 92, 0.28)',
  destroyed: '#475569',
  text: '#e2ecf7',
  muted: '#8ca6cb',
});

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

/**
 * Fast squared-distance circle intersection test without Math.sqrt.
 * @param {number} x1
 * @param {number} y1
 * @param {number} r1
 * @param {number} x2
 * @param {number} y2
 * @param {number} r2
 * @returns {boolean}
 */
export function circlesIntersect(x1, y1, r1, x2, y2, r2) {
  if (
    !Number.isFinite(x1) ||
    !Number.isFinite(y1) ||
    !Number.isFinite(r1) ||
    !Number.isFinite(x2) ||
    !Number.isFinite(y2) ||
    !Number.isFinite(r2)
  ) {
    return false;
  }

  const radiusSum = Math.max(0, r1) + Math.max(0, r2);
  const dx = x2 - x1;
  const dy = y2 - y1;
  return dx * dx + dy * dy <= radiusSum * radiusSum;
}

/**
 * Check collision between two circular entities ({ x, y, radius }).
 * Safely returns false for null, undefined, or malformed objects.
 * @param {{ x: number, y: number, radius: number } | null | undefined} a
 * @param {{ x: number, y: number, radius: number } | null | undefined} b
 * @returns {boolean}
 */
export function entitiesCollide(a, b) {
  if (!a || !b) return false;
  return circlesIntersect(a.x, a.y, a.radius, b.x, b.y, b.radius);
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
