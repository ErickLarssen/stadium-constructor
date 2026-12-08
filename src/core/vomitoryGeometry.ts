// Vomitories (vomitórios, phase 14): openings in the middle of a tier where people come in and
// go out, through a tunnel under the steps. Pure functions: no React, no three.js.
//
// Like in most stadiums, the vomitory is sunk INTO the stand, nothing sticks out above the steps:
//
//   seen from the side                          seen from the field (one vomitory)
//                         rows above ___          seats │ rail          rail │ seats
//                              ___/ │            ──────┤                  ├──────
//                         ___/      │ tunnel           │   ┌──────────┐   │  <- trench walls:
//      trench floor  ____/ (rows cut)│ mouth           │   │  dark    │   │     the cut steps
//   _____/  (row rm) ═══════════════ │ (dark)          │   │  mouth   │   │
//                                                      └───┴──────────┴───┘ <- trench floor
//
// It starts at the middle row of the tier (rm) and takes the rows lower than the opening
// (vomitoryRows), on every VOMITORY_EVERY-th aisle (rowLayout.ts). In those rows the steps are
// cut around the aisle down to a level floor (sectionVomitoryCut, used by the stand concrete),
// their seats are removed (same rule in capacity, seats and stairs), and at the back of the
// trench the dark mouth of the tunnel opens under the first row above it. A railing runs along
// both walls. Only on tiers with enough rows (VOMITORY_MIN_ROWS). Every vomitory of a section is
// the same shape: one unit mesh per tier, placed with instance matrices.

import { fractionAlong, type MeshData, TriangleBuilder, block, type Vec3 } from './meshBuilder'
import { legPointAt, rowPieces, sectionAisleRules, VOMITORY_WALL, VOMITORY_WIDTH, type VomitoryBand } from './rowLayout'
import { type SeatingWithBench, sectionRowGaps } from './rowGaps'
import type { SeatTier } from './seatLayout'
import { type SectionSeating, sectionZone, ZONE_SEAT_WIDTH } from './seating'
import { type PlanLayout, ROUNDED_LAYOUT, sectionPlan, type SectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { buildStepProfile, type StandCut, type StepTier } from './standGeometry'

/** Free height of the opening, and the concrete over it (the first row above is its roof). */
export const VOMITORY_HEIGHT = 2.3
export const VOMITORY_SLAB = 0.3
/** How deep the dark mouth of the tunnel goes into the stand (only its front face is seen). */
const MOUTH_DEPTH = 0.4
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
  // Phase 26: a corner ramp has no vomitories (the openings are cut in straight steps).
  if (tier.transition) return undefined
  const rows = vomitoryRows(tier)
  if (!rows) return undefined
  return { from: tier.setback + rows.first * tier.rowDepth, to: tier.setback + (rows.first + rows.count) * tier.rowDepth }
}

export interface VomitoryUnit {
  /** The dark mouth of the tunnel, at the back of the trench. */
  dark: MeshData
  /** The railings along both walls of the trench. */
  rails: MeshData
}

/**
 * One vomitory in its own frame: x along the row (centered on the aisle), z from the front of
 * the trench (z = 0, front of row rm) along the aisle, y up (absolute heights). The tier must be resolved.
 */
export function buildVomitoryUnit(tier: VomitoryTier): VomitoryUnit {
  const dark = new TriangleBuilder()
  const rails = new TriangleBuilder()
  const rows = vomitoryRows(tier)
  if (!rows) return { dark: dark.build(), rails: rails.build() }
  const steps = buildStepProfile(tier)
  const floor = steps[rows.first].y
  const depth = rows.count * tier.rowDepth
  // The mouth goes up to the floor of the first row above the trench (its roof).
  const roof = steps[rows.first + rows.count].y
  const half = VOMITORY_WIDTH / 2
  const box = (out: TriangleBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) => {
    const p = (x: number, y: number, z: number): Vec3 => [x, y, z]
    block(out, [p(x0, y0, z0), p(x1, y0, z0), p(x1, y0, z1), p(x0, y0, z1), p(x0, y1, z0), p(x1, y1, z0), p(x1, y1, z1), p(x0, y1, z1)])
  }
  box(dark, -half, half, floor, roof, depth - 0.02, depth + MOUTH_DEPTH)
  // Railing on top of both walls: one bar per row (a step higher each row) on posts.
  for (let r = 0; r < rows.count; r++) {
    const step = steps[rows.first + r]
    const z0 = r * tier.rowDepth
    const z1 = z0 + tier.rowDepth
    const top = step.y + RAIL_HEIGHT
    for (const x of [-half - VOMITORY_WALL / 2, half + VOMITORY_WALL / 2 - RAIL_BAR]) {
      box(rails, x, x + RAIL_BAR, top - RAIL_BAR, top, z0, z1)
      box(rails, x, x + RAIL_BAR, step.y, top, z0, z0 + RAIL_BAR)
    }
  }
  return { dark: dark.build(), rails: rails.build() }
}

/**
 * The cut the vomitories make in the steps of a section (for the stand concrete), or undefined.
 * The middle of each opening is found in the first and the last row of the trench (it can lean,
 * see planVomitoryMatrices) and taken as a fraction of the section path.
 */
export function planVomitoryCut(
  tier: SeatTier,
  plan: Pick<SectionPlan, 'seatLegs' | 'path'>,
  seating: SectionSeating & { gaps?: ReturnType<typeof sectionRowGaps> },
): StandCut | undefined {
  const rows = vomitoryRows(tier)
  const band = vomitoryBand(tier)
  if (!rows || !band) return undefined
  const steps = buildStepProfile(tier)
  const rules = sectionAisleRules(tier, plan, ZONE_SEAT_WIDTH[sectionZone(seating)])
  const mid = (s: { dStart: number; dEnd: number }) => (s.dStart + s.dEnd) / 2
  const dFirst = mid(steps[rows.first])
  const dLast = mid(steps[rows.first + rows.count - 1])
  const fractions = (d: number) =>
    rowPieces(plan, seating, d, rules, tier.aisleEvery, band).flatMap((piece) =>
      piece.holes.map((hole) => {
        const { x, z } = legPointAt(piece.leg, hole)
        return fractionAlong(plan.path(d), x, z)
      }),
    )
  const first = fractions(dFirst)
  const last = fractions(dLast)
  if (first.length === 0) return undefined
  const same = last.length === first.length
  return {
    from: band.from,
    to: band.to,
    floor: steps[rows.first].y,
    halfWidth: VOMITORY_WIDTH / 2,
    holes: (d) => {
      const t = dLast > dFirst ? Math.min(1, Math.max(0, (d - dFirst) / (dLast - dFirst))) : 0
      return first.map((f, k) => (same ? f + (last[k] - f) * t : f))
    },
  }
}

/** The vomitory cut of any section, in its local frame (see planVomitoryCut). */
export function sectionVomitoryCut(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SeatingWithBench = {},
): StandCut | undefined {
  return planVomitoryCut(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement, seating.bench) })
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
  seating: SeatingWithBench = {},
): Float32Array {
  return planVomitoryMatrices(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement, seating.bench) })
}
