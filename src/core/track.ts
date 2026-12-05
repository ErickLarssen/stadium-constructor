// Athletics track around the field (oval stadiums only, phase 10).
// Pure functions: no React, no three.js.
//
// A standard 400 m track: two straights of 84.39 m and two half-circle bends with an
// inner radius of 36.5 m, 8 lanes of 1.22 m. It is centered on the field, straights
// along X (like the touchlines). Seen from above it is a "stadium curve": the points at
// distance r from the line between the two bend centers.
//
// The field (105 x 68 m) fits inside: its corners are about 35.5 m from the bend centers.

import { type MeshData, TriangleBuilder } from './meshBuilder'

/** Length of each straight. */
export const TRACK_STRAIGHT = 84.39
/** Radius of the inside edge of lane 1. */
export const TRACK_INNER_RADIUS = 36.5
export const TRACK_LANES = 8
export const TRACK_LANE_WIDTH = 1.22
/** Radius of the outside edge of the last lane. */
export const TRACK_OUTER_RADIUS = TRACK_INNER_RADIUS + TRACK_LANES * TRACK_LANE_WIDTH
/** Free space between the track and the first row of the stands. */
export const TRACK_STANDS_MARGIN = 1.5
/** Width of the white lane lines (5 cm, as in real tracks). */
export const TRACK_LINE_WIDTH = 0.05
/** Straight slices used for each half-circle bend. */
export const TRACK_BEND_SEGMENTS = 64

type Point = [number, number]

/**
 * Closed loop of points [x, z] at distance r from the line between the two bend centers,
 * going around once. Every r gives the same number of points (so two loops can be joined).
 */
export function trackLoop(r: number, bendSegments = TRACK_BEND_SEGMENTS): Point[] {
  const half = TRACK_STRAIGHT / 2
  const points: Point[] = []
  // Right bend (+X, behind the north goal), from -Z to +Z; then the left bend, from +Z to -Z.
  for (const [centerX, start] of [
    [half, -Math.PI / 2],
    [-half, Math.PI / 2],
  ] as const) {
    for (let k = 0; k <= bendSegments; k++) {
      const angle = start + (Math.PI * k) / bendSegments
      points.push([centerX + r * Math.cos(angle), r * Math.sin(angle)])
    }
  }
  return points
}

/**
 * Points (first quarter, x ≥ 0, z ≥ 0) the first row of an oval stadium must go around
 * when the track is on: the outside of the track plus a margin.
 */
export function trackKeepOut(): Point[] {
  const r = TRACK_OUTER_RADIUS + TRACK_STANDS_MARGIN
  const points: Point[] = [[0, r]]
  for (let k = 0; k <= 16; k++) {
    const angle = (Math.PI / 2) * (k / 16)
    points.push([TRACK_STRAIGHT / 2 + r * Math.cos(angle), r * Math.sin(angle)])
  }
  return points
}

/** Flat ring between two loops (radius r1 inside, r2 outside), facing up, at height y. */
function ring(out: TriangleBuilder, r1: number, r2: number, y: number) {
  const inner = trackLoop(r1)
  const outer = trackLoop(r2)
  for (let i = 0; i < inner.length; i++) {
    const j = (i + 1) % inner.length
    out.quad(
      [inner[i][0], y, inner[i][1]],
      [inner[j][0], y, inner[j][1]],
      [outer[j][0], y, outer[j][1]],
      [outer[i][0], y, outer[i][1]],
      [0, 1, 0],
    )
  }
}

/** The track split by color: the running surface, the white lane lines and the grass inside it. */
export interface TrackParts {
  surface: MeshData
  lines: MeshData
  infield: MeshData
}

/** Heights of the flat track layers (a few cm apart, so they never flicker). See scene/Field.tsx. */
export const TRACK_Y = 0.01
export const TRACK_LINES_Y = 0.03
export const INFIELD_Y = -0.025

export function buildTrackParts(): TrackParts {
  const surface = new TriangleBuilder()
  ring(surface, TRACK_INNER_RADIUS, TRACK_OUTER_RADIUS, TRACK_Y)

  const lines = new TriangleBuilder()
  for (let lane = 0; lane <= TRACK_LANES; lane++) {
    const r = TRACK_INNER_RADIUS + lane * TRACK_LANE_WIDTH
    ring(lines, r - TRACK_LINE_WIDTH / 2, r + TRACK_LINE_WIDTH / 2, TRACK_LINES_Y)
  }

  // Grass inside the track (the two "D" areas behind the goals), under the field.
  const infield = new TriangleBuilder()
  const loop = trackLoop(TRACK_INNER_RADIUS)
  for (let i = 1; i < loop.length - 1; i++) {
    infieldTriangle(infield, loop[0], loop[i], loop[i + 1])
  }
  return { surface: surface.build(), lines: lines.build(), infield: infield.build() }
}

/** One flat triangle facing up, at the infield height. */
function infieldTriangle(out: TriangleBuilder, a: Point, b: Point, c: Point) {
  out.triangle([a[0], INFIELD_Y, a[1]], [b[0], INFIELD_Y, b[1]], [c[0], INFIELD_Y, c[1]], [0, 1, 0])
}
