// Vomitories (vomitórios, phase 14): openings in the middle of a tier where people come in and
// go out, through a tunnel under the steps. Pure functions: no React, no three.js.
//
//   seen from the side                         seen from the field (one vomitory)
//             rows above ___                      rail  ┌─────────────┐
//                  ___/                                 │ ┌─────────┐ │ <- roof slab (a landing)
//        rail ┌───┘                                     │ │  dark   │ │ <- side walls
//   ┌─────────┤ slab                                    │ │ opening │ │
//   │ opening │  (dark inside, under the steps)         └─┘         └─┘
//   ┘ (row rm)
//
// It comes out at the middle row of the tier (rm) and takes the rows lower than its roof
// (vomitoryRows), on every VOMITORY_EVERY-th aisle (rowLayout.ts): their seats next to that
// aisle are removed (the same rule in capacity, seats and stairs). Only on tiers with enough
// rows (VOMITORY_MIN_ROWS). Every vomitory of a section is the same shape: one unit mesh per
// tier, placed with instance matrices.

import { type MeshData, TriangleBuilder, block, type Vec3 } from './meshBuilder'
import { legPointAt, rowPieces, sectionAisleRules, VOMITORY_WALL, VOMITORY_WIDTH, type VomitoryBand } from './rowLayout'
import { sectionRowGaps } from './rowGaps'
import type { SeatTier } from './seatLayout'
import { type SectionSeating, sectionZone, ZONE_SEAT_WIDTH } from './seating'
import { type PlanLayout, ROUNDED_LAYOUT, sectionPlan, type SectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { buildStepProfile, type StepTier } from './standGeometry'

/** Free height of the opening, and thickness of its roof slab. */
export const VOMITORY_HEIGHT = 2.3
export const VOMITORY_SLAB = 0.3
/** A tier needs at least this many rows to have vomitories. */
export const VOMITORY_MIN_ROWS = 12
/** Height of the railing around the landing over the opening. */
export const RAIL_HEIGHT = 1
const RAIL_BAR = 0.05

/** The tier fields the vomitories depend on. */
export type VomitoryTier = StepTier & Partial<Pick<Tier, 'vomitories'>>

/** The rows of the opening: the middle row of the tier and the ones lower than its roof. */
export function vomitoryRows(tier: VomitoryTier): { first: number; count: number } | undefined {
  if (!tier.vomitories || tier.rows < VOMITORY_MIN_ROWS) return undefined
  const steps = buildStepProfile(tier)
  const first = Math.floor(tier.rows / 2)
  const roof = steps[first].y + VOMITORY_HEIGHT + VOMITORY_SLAB
  let count = 0
  while (first + count < tier.rows && steps[first + count].y < roof) count++
  // Keep at least one row above it (the opening goes in UNDER the steps).
  if (first + count >= tier.rows) return undefined
  return { first, count }
}

/** The vomitory rows as distances from the field line (for rowPieces). */
export function vomitoryBand(tier: VomitoryTier): VomitoryBand | undefined {
  const rows = vomitoryRows(tier)
  if (!rows) return undefined
  return { from: tier.setback + rows.first * tier.rowDepth, to: tier.setback + (rows.first + rows.count) * tier.rowDepth }
}

export interface VomitoryUnit {
  /** Side walls and roof slab. */
  concrete: MeshData
  /** The dark inside, seen through the opening. */
  dark: MeshData
  /** The railing around the landing over the opening. */
  rails: MeshData
}

/**
 * One vomitory in its own frame: x along the row (centered on the aisle), z outward from the
 * front of the opening (z = 0), y up (absolute heights). The tier must be resolved.
 */
export function buildVomitoryUnit(tier: VomitoryTier): VomitoryUnit {
  const concrete = new TriangleBuilder()
  const dark = new TriangleBuilder()
  const rails = new TriangleBuilder()
  const rows = vomitoryRows(tier)
  if (!rows) return { concrete: concrete.build(), dark: dark.build(), rails: rails.build() }
  const floor = buildStepProfile(tier)[rows.first].y
  const depth = rows.count * tier.rowDepth
  const top = floor + VOMITORY_HEIGHT
  const slabTop = top + VOMITORY_SLAB
  const half = VOMITORY_WIDTH / 2
  const outer = half + VOMITORY_WALL
  const box = (out: TriangleBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const p = (x: number, y: number, z: number): Vec3 => [x, y, z]
    block(out, [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)])
  }
  box(concrete, -outer, -half, floor, slabTop, 0, depth) // left wall
  box(concrete, half, outer, floor, slabTop, 0, depth) // right wall
  box(concrete, -half, half, top, slabTop, 0, depth) // roof slab
  box(dark, -half, half, floor, top, 0.15, depth) // the dark inside (its front face is the opening)
  // Railing around the landing: a top bar on the front and on both sides, with posts.
  const railTop = slabTop + RAIL_HEIGHT
  box(rails, -outer, outer, railTop - RAIL_BAR, railTop, 0, RAIL_BAR)
  for (const x of [-outer, outer - RAIL_BAR]) {
    box(rails, x, x + RAIL_BAR, railTop - RAIL_BAR, railTop, 0, depth)
    for (const z of [0, depth - RAIL_BAR]) box(rails, x, x + RAIL_BAR, slabTop, railTop, z, z + RAIL_BAR)
  }
  return { concrete: concrete.build(), dark: dark.build(), rails: rails.build() }
}

/** Where every vomitory of a section is: one matrix each (column-major), in the section's local frame. */
export function planVomitoryMatrices(tier: SeatTier, plan: Pick<SectionPlan, 'seatLegs'>, seating: SectionSeating & { gaps?: ReturnType<typeof sectionRowGaps> }): Float32Array {
  const rows = vomitoryRows(tier)
  if (!rows) return new Float32Array(0)
  const rules = sectionAisleRules(tier, plan, ZONE_SEAT_WIDTH[sectionZone(seating)])
  const band = vomitoryBand(tier)
  const steps = buildStepProfile(tier)
  const front = steps[rows.first]
  const last = steps[rows.first + rows.count - 1]
  const mid = (s: { dStart: number; dEnd: number }) => (s.dStart + s.dEnd) / 2
  const firstPieces = rowPieces(plan, seating, mid(front), rules, tier.aisleEvery, band)
  const lastPieces = rowPieces(plan, seating, mid(last), rules, tier.aisleEvery, band)
  const out: number[] = []
  firstPieces.forEach((piece, p) => {
    piece.holes.forEach((hole, h) => {
      const a = legPointAt(piece.leg, hole)
      const cos = Math.cos(a.theta)
      const sin = Math.sin(a.theta)
      // The opening follows the aisle: from its middle in the first row to its middle in the last
      // row of the opening. On straight sides and round corners that is straight outward; on L
      // corners and oval curves the aisle leans a little, and so does the opening.
      let dir: [number, number] = [sin, cos]
      const end = lastPieces[p]?.holes[h]
      const run = mid(last) - mid(front)
      if (end !== undefined && run > 1e-6 && lastPieces[p].holes.length === piece.holes.length) {
        const b = legPointAt(lastPieces[p].leg, end)
        dir = [(b.x - a.x) / run, (b.z - a.z) / run]
      }
      // From the middle of the first row back to its front edge (the front of the opening).
      const back = front.dStart - mid(front)
      out.push(cos, 0, -sin, 0, 0, 1, 0, 0, dir[0], 0, dir[1], 0, a.x + dir[0] * back, 0, a.z + dir[1] * back, 1)
    })
  })
  return new Float32Array(out)
}

/** The vomitories of any section, in its local frame. The tier must be resolved. */
export function sectionVomitoryMatrices(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SectionSeating = {},
): Float32Array {
  return planVomitoryMatrices(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement) })
}
