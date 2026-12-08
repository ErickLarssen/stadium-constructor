// Stairs in the aisles (phase 14, step 1). Pure functions: no React, no three.js.
//
// The step of a row is tall (0.4 to 0.8 m): too tall to climb. In every aisle, each row gets
// intermediate steps of at most MAX_STEP_RISE, so people walk up the aisle like on a stair:
//
//   seen from the side (one row)        row r+1 ──┐
//                                         ┌───────┘ <- top of the next row
//                                    ┌────┘ <- intermediate step
//   row r ───────────────────────────┘
//         |<-------- rowDepth -------->|
//
// The aisles are exactly where seatLayout leaves them (same legs, same slot pattern, same
// gaps), so a step never lands on a seat. On a curved corner the rows are longer the farther
// back they are, so the aisles move a little from row to row: the stairs follow them.
// Every step and every yellow safety edge is an instance matrix (InstancedMesh, unit box).

import { MATRIX_SIZE } from './seatLayout'
import { type SeatingWithBench, sectionRowGaps } from './rowGaps'
import { aisleWidth, legPointAt, legRow, rowPieces, sectionAisleRules } from './rowLayout'
import { type SeatingWithGaps, sectionZone, ZONE_SEAT_WIDTH } from './seating'
import { legLength, type PlanLayout, ROUNDED_LAYOUT, type SectionPlan, tierSectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import { buildStepProfile } from './standGeometry'
import { vomitoryBand } from './vomitoryGeometry'
import type { SeatTier } from './seatLayout'

/** Tallest intermediate step of an aisle stair. */
export const MAX_STEP_RISE = 0.2
/** The yellow safety edge on the front of every step: depth and thickness. */
export const NOSING_DEPTH = 0.06
export const NOSING_THICKNESS = 0.02
/** The steps are a bit narrower than the aisle (a few centimeters from the seats on each side). */
export const STAIR_SIDE_GAP = 0.05

/** How many steps climb one row (the row's own floor counts as the first): 1 = no extra step. */
export function stepsPerRow(rise: number): number {
  return Math.max(1, Math.ceil(rise / MAX_STEP_RISE - 1e-9))
}

export interface AisleStairs {
  /** Intermediate steps (concrete, a lighter shade). */
  steps: Float32Array
  /** Yellow safety edges: on the front of every step, the rows' own floors included. */
  nosings: Float32Array
}

/** Writes a box: `width` along the row, `height` up, `depth` outward; centered on (x, y, z), turned by θ. */
function writeBox(out: number[], theta: number, x: number, y: number, z: number, width: number, height: number, depth: number) {
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  // Columns: along the row (cos, 0, -sin), up, outward (sin, 0, cos). Column-major.
  out.push(cos * width, 0, -sin * width, 0, 0, height, 0, 0, sin * depth, 0, cos * depth, 0, x, y, z, 1)
}

/** The aisle stairs of a section along its plan. Uses the same rows, pieces and gaps as the seats. */
export function planAisleStairs(tier: SeatTier, plan: Pick<SectionPlan, 'seatLegs'>, seating: SeatingWithGaps = {}): AisleStairs {
  const steps: number[] = []
  const nosings: number[] = []
  const profile = buildStepProfile(tier)
  const rules = sectionAisleRules(tier, plan, ZONE_SEAT_WIDTH[sectionZone(seating)])
  const band = vomitoryBand(tier)
  profile.forEach((row, r) => {
    const next = profile[r + 1]
    const middle = (row.dStart + row.dEnd) / 2
    const rise = next ? next.y - row.y : 0
    const count = next ? stepsPerRow(rise) : 1
    const depth = (row.dEnd - row.dStart) / count
    for (const piece of rowPieces(plan, seating, middle, rules, tier.aisleEvery, band)) {
      const width = aisleWidth(piece.seatWidth) - 2 * STAIR_SIDE_GAP
      for (const center of legRow(legLength(piece.leg), piece.seatWidth, tier.aisleEvery, piece.rule).aisles) {
        // No stair where a vomitory opens (its walls and landing are there).
        if (piece.holes.includes(center)) continue
        // No stair inside a bench in the stand (it takes those rows there).
        if (piece.drops.some(([a, b]) => center + width / 2 > a && center - width / 2 < b)) continue
        // A corner ramp (phase 26) gives the height of the row's floor at this point.
        const { x, z, theta, y } = legPointAt(piece.leg, center)
        const floor = y ?? row.y
        // Outward from the middle of the row (the leg is at the middle of the step).
        const at = (d: number): [number, number] => [x + Math.sin(theta) * (d - middle), z + Math.cos(theta) * (d - middle)]
        for (let k = 0; k < count; k++) {
          const front = row.dStart + k * depth
          const top = floor + (k * rise) / count
          if (k > 0) {
            const [cx, cz] = at(front + depth / 2)
            writeBox(steps, theta, cx, (floor + top) / 2, cz, width, top - floor, depth)
          }
          const [nx, nz] = at(front + NOSING_DEPTH / 2)
          writeBox(nosings, theta, nx, top + NOSING_THICKNESS / 2, nz, width, NOSING_THICKNESS, NOSING_DEPTH)
        }
      }
    }
  })
  return { steps: new Float32Array(steps), nosings: new Float32Array(nosings) }
}

/** The aisle stairs of any section (side or corner), in its local frame. The tier must be resolved. */
export function sectionAisleStairs(
  placement: SectionPlacement,
  tier: SeatTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  seating: SeatingWithBench = {},
): AisleStairs {
  return planAisleStairs(tier, tierSectionPlan(placement, tier, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement, seating.bench) })
}

/** Number of instances in a matrix array. */
export function instanceCount(matrices: Float32Array): number {
  return matrices.length / MATRIX_SIZE
}
