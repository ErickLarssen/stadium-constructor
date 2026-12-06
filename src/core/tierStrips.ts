// LED strips between tiers (phase 13): a band of LED panels on the front wall of every
// UPPER tier (level 1 and up), like the ribbon boards of big stadiums. Same texts and colors
// as the ad boards around the field; the scene changes the ads every LED_INTERVAL seconds.
// Pure functions: no React, no three.js.
//
//   seen from the side            seen from the field
//      seats ___                   ┌───────────────────────────────┐ <- top of the front wall
//      ┌────/                      │ Banco Aurora │ Pneus Trovão │…│ <- the strip (panels)
//      │LED│ <- front wall         └───────────────────────────────┘
//      └───┘   of the upper tier
//
// The strip runs along the whole section (also around curved corners). It is split into
// panels with the same shape as a board (6 x 0.9), so the text is never stretched.

import { BOARD_HEIGHT, BOARD_LENGTH } from './adBoards'
import { cross, type PlanPath, pointAtFraction, polylineLength, type Vec3 } from './meshBuilder'
import { buildStandColumns, type StepTier } from './standGeometry'

/** Tallest strip, and the gap left above it (the top edge of the front wall). */
export const STRIP_HEIGHT = 1
export const STRIP_TOP_MARGIN = 0.1
/** A front wall lower than this gets no strip. */
export const STRIP_MIN_HEIGHT = 0.4
/** The strip stands this far in front of the wall (so it is not hidden in it). */
export const STRIP_OUT = 0.03
/** The longest straight piece of a panel (a curved panel is bent in pieces this long). */
const PIECE_LENGTH = 1.5

/** One LED panel of the strip: triangles (corner positions, normals, texture coordinates). */
export interface StripPanel {
  positions: Float32Array
  normals: Float32Array
  /** u along the panel (0 = left, 1 = right, seen from the field), v up (0 = bottom, 1 = top). */
  uvs: Float32Array
}

/** Whether a tier gets a strip: every tier above the lower one. */
export function hasTierStrip(tier: { level: number }): boolean {
  return tier.level >= 1
}

/** Bottom and top of the strip on the front wall of a tier, or undefined (wall too low). The tier must be resolved. */
export function stripBand(tier: StepTier): { d: number; bottom: number; top: number } | undefined {
  const first = buildStandColumns(tier)[0]
  if (!first) return undefined
  const top = first.top - STRIP_TOP_MARGIN
  const height = Math.min(STRIP_HEIGHT, top - first.bottom)
  if (height < STRIP_MIN_HEIGHT) return undefined
  return { d: first.dStart - STRIP_OUT, bottom: top - height, top }
}

/** The panels of the strip of one section, along its plan path (local frame of the section). */
export function buildStripPanels(tier: StepTier, path: PlanPath): StripPanel[] {
  const band = stripBand(tier)
  if (!band) return []
  return buildBandPanels(path, band, BOARD_LENGTH / BOARD_HEIGHT)
}

/**
 * LED panels facing the field along a plan path at distance band.d, from band.bottom to
 * band.top, all the same length, as close as possible to `aspect` (length / height).
 * Also used by the 360° LED ring of the video screens (screens.ts).
 */
export function buildBandPanels(path: PlanPath, band: { d: number; bottom: number; top: number }, aspect: number): StripPanel[] {
  const line = path(band.d)
  const length = polylineLength(line)
  const height = band.top - band.bottom
  // Panels as close as possible to the board shape (same text proportions), all the same length.
  const target = height * aspect
  const count = Math.max(1, Math.round(length / target))
  if (length < target / 2) return []

  const at = (f: number) => pointAtFraction(line, f)
  const panels: StripPanel[] = []
  for (let k = 0; k < count; k++) {
    const f0 = k / count
    const f1 = (k + 1) / count
    const pieces = Math.max(1, Math.ceil(length / count / PIECE_LENGTH))
    // Which way is "right" for someone on the field looking at this panel?
    // Looking outward (o), right = o × up = (-oz, 0, ox); outward = the path's direction turned (see standGeometry).
    const mid = at((f0 + f1) / 2)
    const outward: Vec3 = [-mid.direction[1], 0, mid.direction[0]]
    const along: Vec3 = [mid.direction[0], 0, mid.direction[1]]
    const right: Vec3 = [-outward[2], 0, outward[0]]
    const flip = along[0] * right[0] + along[2] * right[2] < 0
    const positions: number[] = []
    const normals: number[] = []
    const uvs: number[] = []
    for (let i = 0; i < pieces; i++) {
      const a = at(f0 + ((f1 - f0) * i) / pieces)
      const b = at(f0 + ((f1 - f0) * (i + 1)) / pieces)
      const ua = flip ? 1 - i / pieces : i / pieces
      const ub = flip ? 1 - (i + 1) / pieces : (i + 1) / pieces
      const p = (point: readonly number[], y: number): Vec3 => [point[0], y, point[1]]
      const a0 = p(a.point, band.bottom)
      const b0 = p(b.point, band.bottom)
      const b1 = p(b.point, band.top)
      const a1 = p(a.point, band.top)
      // Faces the field: opposite of outward, at the middle of this piece.
      const dir = pointAtFraction(line, f0 + ((f1 - f0) * (i + 0.5)) / pieces).direction
      const normal: Vec3 = [dir[1], 0, -dir[0]]
      const corners: [Vec3, number, number][] = [
        [a0, ua, 0],
        [b0, ub, 0],
        [b1, ub, 1],
        [a0, ua, 0],
        [b1, ub, 1],
        [a1, ua, 1],
      ]
      // Keep the triangles facing the field (three.js only draws the front).
      const facing = cross([b0[0] - a0[0], b0[1] - a0[1], b0[2] - a0[2]], [b1[0] - a0[0], b1[1] - a0[1], b1[2] - a0[2]])
      const reversed = facing[0] * normal[0] + facing[1] * normal[1] + facing[2] * normal[2] < 0
      const ordered = reversed ? [corners[0], corners[2], corners[1], corners[3], corners[5], corners[4]] : corners
      for (const [point, u, v] of ordered) {
        positions.push(...point)
        normals.push(...normal)
        uvs.push(u, v)
      }
    }
    panels.push({ positions: new Float32Array(positions), normals: new Float32Array(normals), uvs: new Float32Array(uvs) })
  }
  return panels
}
