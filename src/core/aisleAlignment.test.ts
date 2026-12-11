// Phase 27, step 1: with TV booths or a tribune, the aisles of a side stay in line from row to row
// (before, the rows the booths cut and the pieces beside a tribune laid out their aisles on their own).
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { legPointAt, legRow, rowPieces, sectionAisleRules } from './rowLayout'
import { sectionRowGaps } from './rowGaps'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, legLength, resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { StadiumShape, StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { vomitoryBand } from './vomitoryGeometry'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'oval']

/** Large stadium with TV booths in the middle tier and a tribune and a VIP side in the lower one. */
function busyStadium(shape: StadiumShape): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.tiers[1].broadcast = { booths: 10 }
  spec.tiers[0].sections = spec.tiers[0].sections.map((section) => {
    if (section.placement.kind !== 'side') return section
    if (section.placement.side === 'west') return { ...section, tribune: { width: 20 } }
    if (section.placement.side === 'east') return { ...section, seating: 'vip' as const }
    return section
  })
  return spec
}

/** The plan x of every aisle of every row of a straight side, row by row. */
function sideAisles(spec: StadiumSpec, tierIndex: number, side: 'west' | 'east'): number[][] {
  const layout = resolvePlanLayout(spec)
  const tier = resolveTiers(spec.tiers)[tierIndex]
  const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === side)!
  const own = tierAt(tier, section.placement)
  const plan = sectionPlan(section.placement, layout, spec.field)
  const seating = { ...section, gaps: sectionRowGaps(own, section.placement) }
  const rules = sectionAisleRules(own, plan, section)
  const rows: number[][] = []
  for (let k = 0; k < own.rows; k++) {
    const d = own.setback + (k + 0.5) * own.rowDepth
    rows.push(
      rowPieces(plan, seating, d, rules, own.aisleEvery, vomitoryBand(own)).flatMap((piece) =>
        legRow(legLength(piece.leg), piece.seatWidth, own.aisleEvery, piece.rule).aisles.map((s) => legPointAt(piece.leg, s).x),
      ),
    )
  }
  return rows
}

describe('aisles in line with TV booths, a tribune and a VIP side (phase 27, step 1)', () => {
  it.each(SHAPES)('every aisle has one in the row in front, at most 10 cm away (%s)', (shape) => {
    const spec = busyStadium(shape)
    // Middle tier west: the booths. Lower tier west: the tribune. Lower tier east: VIP.
    for (const [tier, side] of [[1, 'west'], [0, 'west'], [0, 'east']] as const) {
      const rows = sideAisles(spec, tier, side)
      for (let k = 1; k < rows.length; k++) {
        for (const x of rows[k]) {
          expect(Math.min(...rows[k - 1].map((front) => Math.abs(front - x)))).toBeLessThan(0.1)
        }
      }
    }
  })

  it('the rows of the booths keep the aisles of the rows in front (rounded: exactly)', () => {
    const rows = sideAisles(busyStadium('rounded'), 1, 'west')
    for (const row of rows) expect(row).toEqual(rows[0])
  })

  it.each(SHAPES)('drawn seats = capacity (%s)', (shape) => {
    const spec = busyStadium(shape)
    const layout = resolvePlanLayout(spec)
    let drawn = 0
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout, section).length / MATRIX_SIZE
      }
    }
    expect(drawn).toBe(computeCapacity(spec))
  })
})
