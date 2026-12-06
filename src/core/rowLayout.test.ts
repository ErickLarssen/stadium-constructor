import { describe, expect, it } from 'vitest'
import { seatsInRow } from './capacity'
import { SEAT_WIDTH } from './constants'
import { aisleWidth, CLASSIC, legRow, radialBlocks, sectionAisleRules } from './rowLayout'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { StadiumShape } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

describe('row layout', () => {
  it('classic rule: the same seats as seatsInRow', () => {
    for (const length of [10, 21, 68, 105, 37.3]) {
      expect(legRow(length, SEAT_WIDTH, 20).seats.length).toBe(seatsInRow(length, 20))
    }
  })

  it('radial rule: equal blocks, aisles at the same fraction in every row, at least 1 m wide', () => {
    const blocks = radialBlocks(80, 20, SEAT_WIDTH)
    for (const length of [20, 40, 80]) {
      const row = legRow(length, SEAT_WIDTH, 20, { kind: 'radial', blocks })
      expect(row.aisles.map((a) => a / length)).toEqual(Array.from({ length: blocks - 1 }, (_, k) => (k + 1) / blocks))
      // No seat in an aisle.
      for (const aisle of row.aisles) {
        for (const seat of row.seats) expect(Math.abs(seat - aisle)).toBeGreaterThanOrEqual(aisleWidth(SEAT_WIDTH) / 2 + SEAT_WIDTH / 2 - 1e-9)
      }
    }
    // The longest row: no block has more than aisleEvery seats.
    const longest = legRow(80, SEAT_WIDTH, 20, { kind: 'radial', blocks })
    for (let k = 0; k < blocks; k++) expect(longest.blocks.filter((b) => b === k).length).toBeLessThanOrEqual(20)
  })

  for (const shape of ['rounded', 'square', 'oval'] as StadiumShape[]) {
    it(`${shape}: straight sides keep the classic rule; corners get straight aisles`, () => {
      const spec = createLargeStadiumSpec()
      spec.layout = { ...spec.layout, shape }
      const layout = resolvePlanLayout(spec)
      const tier = resolveTiers(spec.tiers)[0]
      for (const section of tier.sections) {
        const plan = sectionPlan(section.placement, layout, spec.field)
        const rules = sectionAisleRules(tier, plan, SEAT_WIDTH)
        if (section.placement.kind === 'corner' && shape !== 'oval') {
          expect(rules.length).toBeGreaterThan(0)
          expect(rules.every((rule) => rule.kind === 'radial')).toBe(true)
        }
        if (section.placement.kind === 'side' && shape !== 'oval') expect(rules.every((rule) => rule === CLASSIC)).toBe(true)
      }
    })
  }
})
