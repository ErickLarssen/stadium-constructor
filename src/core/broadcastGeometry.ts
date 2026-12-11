// TV broadcast booths (cabines de transmissão, phase 11).
// Pure functions: no React, no three.js.
//
// Like in most stadiums, the booths are a row of small glazed rooms at the TOP of the main
// side (west), centered on the halfway line, with the main camera platform in the middle:
//
//   [booth][booth][booth][ camera platform ][booth][booth][booth]
//
// They take the last rows of the chosen tier (at least BOOTH_DEPTH deep), so the seats
// under them are removed (broadcastGap, used by capacity and seat drawing alike), plus an
// aisle on each side for the people working there.
//
// Only one tier can have them (tier.broadcast); the schema checks it.

import { AISLE_WIDTH } from './constants'
import { block, type MeshData, type PlanPath, pointAtFraction, polylineLength, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { RowGap } from './seating'
import { type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { rowRise, tierBackEdge, tierTopHeight } from './tierLayout'

/** Width of one booth (a commentary position for 2 or 3 people). */
export const BOOTH_WIDTH = 2.5
/** The booths take at least this depth of the back rows. */
export const BOOTH_DEPTH = 2.5
/** Free height inside a booth. */
export const BOOTH_HEIGHT = 2.5
/** Thickness of the booth roof slab. */
export const BOOTH_ROOF_THICKNESS = 0.2
/** Width of the open main camera platform in the middle of the row. */
export const CAMERA_PLATFORM_WIDTH = 4
/** Number of booths allowed (slider range). */
export const BOOTH_COUNT = { min: 4, max: 20, step: 1, default: 8 } as const

/** The fields of a tier the booths depend on. */
export type BroadcastTier = Pick<Tier, 'rows' | 'rowDepth' | 'setback' | 'broadcast'>

/** Whether this placement is where the booths go: the main side (west). */
export function isBroadcastSide(placement: SectionPlacement): boolean {
  return placement.kind === 'side' && placement.side === 'west'
}

/** How many back rows the booths take. */
export function boothRows(tier: Pick<Tier, 'rows' | 'rowDepth'>): number {
  return Math.min(tier.rows, Math.ceil(BOOTH_DEPTH / tier.rowDepth - 1e-9))
}

/** Total width of the booth row (booths + camera platform), in meters. */
export function broadcastWidth(booths: number): number {
  return booths * BOOTH_WIDTH + CAMERA_PLATFORM_WIDTH
}

/**
 * The seats the booths remove from a section: rows from `from` (the first row the booths
 * take) lose the booth row plus an aisle on each side. Undefined when this section has no booths.
 * The tier must be resolved (absolute setback).
 */
export function broadcastGap(tier: BroadcastTier, placement: SectionPlacement): RowGap | undefined {
  if (!tier.broadcast || !isBroadcastSide(placement)) return undefined
  const from = tier.setback + (tier.rows - boothRows(tier)) * tier.rowDepth
  // The booths are centered on the halfway line (x = 0 of the side). The stretch only drops seats:
  // the row keeps its aisles, lined up with the rows in front (phase 27, step 1).
  const half = broadcastWidth(tier.broadcast.booths) / 2 + AISLE_WIDTH
  return { from, to: Infinity, x: [-half, half] }
}

export interface BroadcastParts {
  /** Plinth, roofs, walls, dividers and the platform railing. */
  structure: MeshData
  glass: MeshData
  /** The main TV camera on its tripod. */
  camera: MeshData
}

/**
 * The booths of the main side, along its plan path (local frame of the section).
 * The tier must be resolved and have `broadcast`.
 */
export function buildBroadcastParts(tier: BroadcastTier & Parameters<typeof tierTopHeight>[0], path: PlanPath): BroadcastParts {
  const structure = new TriangleBuilder()
  const glass = new TriangleBuilder()
  const camera = new TriangleBuilder()
  const booths = tier.broadcast?.booths ?? 0
  if (booths === 0) return { structure: structure.build(), glass: glass.build(), camera: camera.build() }

  const rows = boothRows(tier)
  const from = tier.setback + (tier.rows - rows) * tier.rowDepth
  const back = tierBackEdge(tier)
  const floor = tierTopHeight(tier)
  const plinthBottom = tier.baseHeight + rowRise(tier, tier.rows - rows)
  const length = polylineLength(path(from))
  const width = Math.min(broadcastWidth(booths), length)

  // A point at `s` meters from the middle of the side (measured along the row at `from`), `d` from the field line.
  const at = (s: number, d: number, y: number): Vec3 => {
    const { point } = pointAtFraction(path(d), 0.5 + s / length)
    return [point[0], y, point[1]]
  }
  const box = (out: TriangleBuilder, s0: number, s1: number, d0: number, d1: number, y0: number, y1: number) => {
    if (s1 - s0 < 1e-6 || d1 - d0 < 1e-6 || y1 - y0 < 1e-6) return
    block(out, [at(s0, d0, y0), at(s1, d0, y0), at(s1, d1, y0), at(s0, d1, y0), at(s0, d0, y1), at(s1, d0, y1), at(s1, d1, y1), at(s0, d1, y1)])
  }

  // Level floor over the back rows: a block from the first booth row up to the last row.
  box(structure, -width / 2, width / 2, from, back, plinthBottom, floor)

  // The row: booths on the left, the camera platform, booths on the right.
  const left = Math.floor(booths / 2)
  const start = -width / 2
  const platformStart = start + left * BOOTH_WIDTH
  const platformEnd = platformStart + CAMERA_PLATFORM_WIDTH
  const top = floor + BOOTH_HEIGHT
  const wall = 0.1
  const boothRun = (s0: number, count: number) => {
    const s1 = s0 + count * BOOTH_WIDTH
    if (count === 0) return
    box(structure, s0, s1, from, back, top, top + BOOTH_ROOF_THICKNESS) // roof
    box(structure, s0, s1, back - 0.15, back, floor, top) // back wall
    for (let k = 0; k <= count; k++) {
      // Walls between booths (and at both ends of the run).
      const s = s0 + k * BOOTH_WIDTH
      box(structure, Math.max(s0, s - wall / 2), Math.min(s1, s + wall / 2), from, back - 0.15, floor, top)
    }
    // Glass front, facing the field.
    const g = from + 0.05
    const a = pointAtFraction(path(g), 0.5 + s0 / length)
    const normal: Vec3 = [a.direction[1], 0, -a.direction[0]] // toward the field (opposite of outward)
    glass.quad(at(s0, g, floor), at(s1, g, floor), at(s1, g, top), at(s0, g, top), normal)
  }
  boothRun(start, left)
  boothRun(platformEnd, booths - left)

  // Camera platform: open, with a low railing at the front and the main camera in the middle.
  box(structure, platformStart, platformEnd, from, from + 0.1, floor, floor + 1)
  const d = from + 1.2
  box(camera, -0.08, 0.08, d - 0.08, d + 0.08, floor, floor + 1.2) // tripod column
  box(camera, -0.15, 0.15, d - 0.35, d + 0.3, floor + 1.2, floor + 1.55) // camera body
  box(camera, -0.08, 0.08, d - 0.6, d - 0.35, floor + 1.28, floor + 1.46) // lens, pointing at the field

  return { structure: structure.build(), glass: glass.build(), camera: camera.build() }
}

/** The booths of a section (only the main side of the tier with booths), in its local frame. */
export function buildSectionBroadcastParts(
  placement: SectionPlacement,
  tier: BroadcastTier & Parameters<typeof tierTopHeight>[0],
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
): BroadcastParts {
  return buildBroadcastParts(tier, sectionPlan(placement, layout, field).path)
}
