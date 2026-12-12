// The outside wall as one continuous line (phase 29): the sections of core/facadeSkin.ts joined end
// to end, so a drawing, a fold or a long bar goes round the stadium with no seam at the corners.
// A stadium with open corners gives one run per side. Pure functions.

import { outlineMiters, type SkinOutline, type SkinProfile, type SkinSection, skinPoint } from '../facadeSkin'
import { cross, type Vec3 } from '../meshBuilder'

export interface SkinRun extends SkinOutline {
  /** The top of the wall over each piece of the outline (sections can have different heights). */
  tops: number[]
  /** The highest top. */
  top: number
  /** It goes all the way round. */
  closed: boolean
}

/** Two ends closer than this are the same corner (walls of neighbors can differ by a roof edge). */
const JOIN = 1.2

/** A run from its outline. The order must be such that outward = along × up (see skinRuns). */
export function makeRun(points: Vec3[], tops: number[], bottom: number, closed: boolean, profile?: Omit<SkinProfile, 'miters'>): SkinRun {
  const normals: Vec3[] = []
  const distances = [0]
  for (let i = 0; i < points.length - 1; i++) {
    const dx = points[i + 1][0] - points[i][0]
    const dz = points[i + 1][2] - points[i][2]
    const length = Math.hypot(dx, dz)
    normals.push([-dz / length, 0, dx / length])
    distances.push(distances[i] + length)
  }
  return {
    points,
    distances,
    normals,
    tops,
    top: Math.max(...tops),
    bottom,
    closed,
    ...(profile ? { profile: { ...profile, miters: outlineMiters(normals, closed) } } : {}),
  }
}

/** The sections joined into runs. */
export function skinRuns(sections: readonly SkinSection[]): SkinRun[] {
  // Every section in the direction where outward = along × up.
  const left = sections.map((section) => {
    const { points, normals, top } = section
    const facing = cross([points[1][0] - points[0][0], 0, points[1][2] - points[0][2]], [0, 1, 0])
    const forward = facing[0] * normals[0][0] + facing[2] * normals[0][2] > 0
    return { points: forward ? points : [...points].reverse(), top }
  })
  const near = (a: Vec3, b: Vec3) => Math.hypot(a[0] - b[0], a[2] - b[2]) < JOIN
  const runs: SkinRun[] = []
  while (left.length > 0) {
    const first = left.shift()!
    const points = [...first.points]
    const tops = first.points.slice(1).map(() => first.top)
    const add = (piece: (typeof left)[number], atEnd: boolean) => {
      const others = atEnd ? piece.points : [...piece.points].reverse()
      for (const point of others) {
        const last = atEnd ? points[points.length - 1] : points[0]
        if (Math.hypot(last[0] - point[0], last[2] - point[2]) < 0.02) continue
        if (atEnd) {
          points.push(point)
          tops.push(piece.top)
        } else {
          points.unshift(point)
          tops.unshift(piece.top)
        }
      }
    }
    for (;;) {
      const after = left.findIndex((piece) => near(piece.points[0], points[points.length - 1]))
      if (after >= 0) {
        add(left.splice(after, 1)[0], true)
        continue
      }
      const before = left.findIndex((piece) => near(piece.points[piece.points.length - 1], points[0]))
      if (before < 0) break
      add(left.splice(before, 1)[0], false)
    }
    const closed = points.length > 3 && near(points[0], points[points.length - 1])
    if (closed) points[points.length - 1] = points[0]
    runs.push(makeRun(points, tops, sections[0].bottom, closed, sections[0].profile))
  }
  return runs
}

export const runLength = (run: SkinRun): number => run.distances[run.distances.length - 1]

/** The top of the wall at a distance along the run. */
export function runTop(run: SkinRun, s: number): number {
  let i = 0
  let last = run.tops.length - 1
  while (i < last) {
    const middle = (i + last) >> 1
    if (run.distances[middle + 1] < s) i = middle + 1
    else last = middle
  }
  return run.tops[i]
}

export interface Frame {
  position: Vec3
  along: Vec3
  up: Vec3
  normal: Vec3
}

/** The wall at a point: where it is, and its three directions (they lean with the profile). */
export function wallFrame(run: SkinRun, s: number, y: number): Frame {
  const { position, along, normal } = skinPoint(run, s, y)
  if (!run.profile) return { position, along, up: [0, 1, 0], normal }
  const above = skinPoint(run, s, y + 0.5).position
  const below = skinPoint(run, s, y - 0.5).position
  const rise = [above[0] - below[0], 1, above[2] - below[2]]
  // Only the part across the wall: "along" stays as it is.
  const side = rise[0] * along[0] + rise[2] * along[2]
  const up: Vec3 = [rise[0] - along[0] * side, 1, rise[2] - along[2] * side]
  const size = Math.hypot(...up)
  up[0] /= size
  up[1] /= size
  up[2] /= size
  return { position, along, up, normal: cross(along, up) }
}
