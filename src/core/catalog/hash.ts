// Fixed "random" numbers: the same input always gives the same number, so whoever opens the link
// sees exactly the same stadium. Pure functions.

/** A number from 0 to 1 that depends only on (i, j, salt). */
export function hash(i: number, j = 0, salt = 0): number {
  let h = Math.imul(i | 0, 374761393) ^ Math.imul(j | 0, 668265263) ^ Math.imul(salt | 0, 1274126177)
  h = Math.imul(h ^ (h >>> 13), 1103515245)
  h = Math.imul(h ^ (h >>> 16), 2246822519)
  return ((h ^ (h >>> 13)) >>> 0) / 4294967296
}

const smooth = (t: number) => t * t * (3 - 2 * t)
const wrap = (i: number, n: number) => ((i % n) + n) % n

/** Smooth noise from 0 to 1 that repeats every `nx` × `ny` cells (so a drawing has no seam). */
export function noise(x: number, y: number, nx: number, ny: number, salt = 0): number {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const fx = smooth(x - i)
  const fy = smooth(y - j)
  const at = (a: number, b: number) => hash(wrap(a, nx), wrap(b, ny), salt)
  const low = at(i, j) + (at(i + 1, j) - at(i, j)) * fx
  const high = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * fx
  return low + (high - low) * fy
}

/**
 * The irregular cells around random points (Voronoi), one per grid cell, repeating every nx × ny:
 * the distance to the nearest point, how much farther the second one is (0 on the border between
 * two cells) and a number from 0 to 1 that belongs to the cell.
 */
export function irregularCell(x: number, y: number, nx: number, ny: number, salt = 0): { distance: number; border: number; id: number } {
  const i = Math.floor(x)
  const j = Math.floor(y)
  let first = Infinity
  let second = Infinity
  let id = 0
  for (let di = -1; di <= 1; di++) {
    for (let dj = -1; dj <= 1; dj++) {
      const a = wrap(i + di, nx)
      const b = wrap(j + dj, ny)
      const px = i + di + 0.5 + (hash(a, b, salt) - 0.5) * 0.8
      const py = j + dj + 0.5 + (hash(a, b, salt + 1) - 0.5) * 0.8
      const d = Math.hypot(px - x, py - y)
      if (d < first) {
        second = first
        first = d
        id = hash(a, b, salt + 2)
      } else if (d < second) second = d
    }
  }
  return { distance: first, border: second - first, id }
}
