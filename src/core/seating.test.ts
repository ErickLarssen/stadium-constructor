import { describe, expect, it } from 'vitest'
import { aisleSlots, computeCapacity, sectionCapacity, seatsInRow } from './capacity'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { subLeg, ZONE_SEAT_WIDTH, zoneLegs } from './seating'
import { isSectionBuilt, legLength, resolvePlanLayout, type SeatLeg } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

const line: SeatLeg = { kind: 'line', start: [-50, 10], end: [50, 10] }

/** The big test stadium with VIP corners and a 20 m tribune on the east side of the lower tier. */
function vipStadium(shape: StadiumShape): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.tiers = spec.tiers.map((tier) => ({
    ...tier,
    sections: tier.sections.map((section) => {
      if (section.placement.kind === 'corner') return { ...section, seating: 'vip' as const }
      if (tier.level === 0 && section.placement.side === 'east') return { ...section, tribune: { width: 20 } }
      return section
    }),
  }))
  return spec
}

describe('seat widths', () => {
  it('aisles are always at least 1 m wide', () => {
    expect(aisleSlots(0.5)).toBe(2)
    expect(aisleSlots(0.6) * 0.6).toBeGreaterThanOrEqual(1)
    expect(aisleSlots(0.75) * 0.75).toBeGreaterThanOrEqual(1)
  })

  it('wider seats: fewer seats in the same row', () => {
    expect(seatsInRow(105, 20, ZONE_SEAT_WIDTH.vip)).toBeLessThan(seatsInRow(105, 20))
    expect(seatsInRow(105, 20, ZONE_SEAT_WIDTH.tribune)).toBeLessThan(seatsInRow(105, 20, ZONE_SEAT_WIDTH.vip))
  })
})

describe('subLeg', () => {
  it('cuts a line, an arc and a polyline at the right lengths', () => {
    expect(legLength(subLeg(line, 10, 30))).toBeCloseTo(20)
    const arc: SeatLeg = { kind: 'arc', radius: 10, from: 0, to: Math.PI / 2 }
    expect(legLength(subLeg(arc, 2, 7))).toBeCloseTo(5)
    const poly: SeatLeg = { kind: 'polyline', points: [[0, 0], [10, 0], [10, 10], [20, 10]] }
    const piece = subLeg(poly, 5, 25)
    expect(legLength(piece)).toBeCloseTo(20)
    expect(piece.kind === 'polyline' && piece.points[0]).toEqual([5, 0])
  })
})

describe('zoneLegs', () => {
  it('without a tribune: one piece per leg, in the section zone', () => {
    expect(zoneLegs([line], {})).toEqual([{ leg: line, zone: 'popular', seatWidth: 0.5 }])
    expect(zoneLegs([line], { seating: 'vip' })[0].seatWidth).toBe(0.6)
  })

  it('with a tribune: section zone, aisle, tribune in the middle, aisle, section zone', () => {
    const [left, tribune, right] = zoneLegs([line], { tribune: { width: 20 } })
    expect(tribune.zone).toBe('tribune')
    expect(legLength(tribune.leg)).toBeCloseTo(20)
    expect(tribune.leg.kind === 'line' && tribune.leg.start[0]).toBeCloseTo(-10)
    expect(legLength(left.leg)).toBeCloseTo(39) // (100 - 20) / 2 - 1 m aisle
    expect(legLength(right.leg)).toBeCloseTo(39)
  })
})

describe('sector types in every shape', () => {
  for (const shape of ['rounded', 'square', 'rectangular', 'oval'] as StadiumShape[]) {
    it(`${shape}: seats drawn = capacity, and VIP/tribune hold fewer seats`, () => {
      const spec = vipStadium(shape)
      const plain = createLargeStadiumSpec()
      plain.layout = { ...plain.layout, shape }
      const layout = resolvePlanLayout(spec)
      let drawn = 0
      for (const tier of resolveTiers(spec.tiers)) {
        for (const section of tier.sections) {
          if (!isSectionBuilt(section, layout)) continue
          const seats = sectionSeatMatrices(section.placement, tier, spec.field, layout, section).length / MATRIX_SIZE
          expect(seats).toBe(sectionCapacity(section, tier, spec.field, layout))
          drawn += seats
        }
      }
      expect(drawn).toBe(computeCapacity(spec))
      expect(computeCapacity(spec)).toBeLessThan(computeCapacity(plain))
    })
  }

  it('tribune seats are in the middle of the side, wider apart', () => {
    const spec = vipStadium('rounded')
    const tier = resolveTiers(spec.tiers)[0]
    const east = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'east')!
    const matrices = sectionSeatMatrices(east.placement, tier, spec.field, resolvePlanLayout(spec), east)
    // A tribune seat is stretched 0.75 / 0.5 = 1.5 times sideways (matrix column 0).
    const wide: number[] = []
    for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
      const o = i * MATRIX_SIZE
      if (Math.hypot(matrices[o], matrices[o + 2]) > 1.4) wide.push(seatPosition(matrices, i)[0])
    }
    expect(wide.length).toBeGreaterThan(0)
    expect(Math.max(...wide.map(Math.abs))).toBeLessThanOrEqual(10)
  })
})

describe('schema', () => {
  it('accepts sector types and a tribune on a side, refuses a tribune in a corner', () => {
    const spec = createDefaultSpec()
    const sections = spec.tiers[0].sections
    const side = sections.findIndex((s) => s.placement.kind === 'side')
    const corner = sections.findIndex((s) => s.placement.kind === 'corner')
    sections[side] = { ...sections[side], seating: 'vip', tribune: { width: 20 } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    sections[corner] = { ...sections[corner], tribune: { width: 20 } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })
})
