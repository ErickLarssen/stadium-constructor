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

import { aisleSlots, isSeatSlot, slotsInRow } from './capacity'
import { MATRIX_SIZE } from './seatLayout'
import { sectionRowGaps } from './rowGaps'
import { type SeatingWithGaps, type SectionSeating, zoneLegs } from './seating'
import { legLength, type PlanLayout, ROUNDED_LAYOUT, type SeatLeg, sectionPlan, type SectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import { buildStepProfile } from './standGeometry'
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

/** A point of a leg at a (fractional) slot, with the turn θ of a seat there (same math as seatLayout). */
export function legSlotPoint(leg: SeatLeg, seatWidth: number, slot: number): { x: number; z: number; theta: number } {
  const length = legLength(leg)
  const slots = slotsInRow(length, seatWidth)
  if (leg.kind === 'arc') {
    const slotAngle = seatWidth / leg.radius
    const theta = leg.from + (leg.to - leg.from - slots * slotAngle) / 2 + slotAngle / 2 + slot * slotAngle
    return { x: leg.radius * Math.sin(theta), z: leg.radius * Math.cos(theta), theta }
  }
  const s = (length - slots * seatWidth) / 2 + seatWidth / 2 + slot * seatWidth
  if (leg.kind === 'line') {
    const dx = (leg.end[0] - leg.start[0]) / length
    const dz = (leg.end[1] - leg.start[1]) / length
    return { x: leg.start[0] + dx * s, z: leg.start[1] + dz * s, theta: Math.atan2(-dz, dx) }
  }
  let walked = 0
  for (let i = 1; i < leg.points.length; i++) {
    const a = leg.points[i - 1]
    const b = leg.points[i]
    const segment = Math.hypot(b[0] - a[0], b[1] - a[1])
    if (s <= walked + segment || i === leg.points.length - 1) {
      const dx = (b[0] - a[0]) / segment
      const dz = (b[1] - a[1]) / segment
      const along = s - walked
      return { x: a[0] + dx * along, z: a[1] + dz * along, theta: Math.atan2(-dz, dx) }
    }
    walked += segment
  }
  const [x, z] = leg.points[0]
  return { x, z, theta: 0 }
}

/** The middle slot (fractional) of every aisle of a leg that has seats on both sides. */
export function aisleCenters(leg: SeatLeg, aisleEvery: number, seatWidth: number): number[] {
  const slots = slotsInRow(legLength(leg), seatWidth)
  const aisle = aisleSlots(seatWidth)
  const centers: number[] = []
  for (let slot = 0; slot < slots; slot++) {
    // The first slot of an aisle, with a seat right after it (not the empty end of a row).
    const starts = !isSeatSlot(slot, aisleEvery, aisle) && (slot === 0 || isSeatSlot(slot - 1, aisleEvery, aisle))
    if (starts && slot > 0 && slot + aisle < slots) centers.push(slot + (aisle - 1) / 2)
  }
  return centers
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
  profile.forEach((row, r) => {
    const next = profile[r + 1]
    const middle = (row.dStart + row.dEnd) / 2
    const rise = next ? next.y - row.y : 0
    const count = next ? stepsPerRow(rise) : 1
    const depth = (row.dEnd - row.dStart) / count
    for (const piece of zoneLegs(plan.seatLegs(middle), seating, middle)) {
      const width = aisleSlots(piece.seatWidth) * piece.seatWidth - 2 * STAIR_SIDE_GAP
      for (const center of aisleCenters(piece.leg, tier.aisleEvery, piece.seatWidth)) {
        const { x, z, theta } = legSlotPoint(piece.leg, piece.seatWidth, center)
        // Outward from the middle of the row (the leg is at the middle of the step).
        const at = (d: number): [number, number] => [x + Math.sin(theta) * (d - middle), z + Math.cos(theta) * (d - middle)]
        for (let k = 0; k < count; k++) {
          const front = row.dStart + k * depth
          const top = row.y + (k * rise) / count
          if (k > 0) {
            const [cx, cz] = at(front + depth / 2)
            writeBox(steps, theta, cx, (row.y + top) / 2, cz, width, top - row.y, depth)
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
  seating: SectionSeating = {},
): AisleStairs {
  return planAisleStairs(tier, sectionPlan(placement, layout, field), { ...seating, gaps: sectionRowGaps(tier, placement) })
}

/** Number of instances in a matrix array. */
export function instanceCount(matrices: Float32Array): number {
  return matrices.length / MATRIX_SIZE
}
