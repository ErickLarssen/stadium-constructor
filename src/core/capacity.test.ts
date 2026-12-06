import { describe, expect, it } from 'vitest'
import { computeCapacity, rowLength, sectionCapacity, seatsInRow, tierCapacity } from './capacity'
import { legRow, radialBlocks } from './rowLayout'
import { SEAT_WIDTH } from './constants'
import { createDefaultSpec, type Section, type Tier } from './spec'

const field = createDefaultSpec().field
const baseTier = (): Tier => createDefaultSpec().tiers[0]
const findSection = (tier: Tier, id: string): Section => {
  const section = tier.sections.find((s) => s.id === id)
  if (!section) throw new Error(`section ${id} not found`)
  return section
}

describe('seatsInRow (aisles)', () => {
  it('fits 192 seats in 105 m with an aisle every 20 seats', () => {
    // 210 slots -> 9 blocks of (20 seats + 2 aisle slots) = 198 slots, 12 left over
    expect(seatsInRow(105, 20)).toBe(192)
  })

  it('fits 124 seats in 68 m with an aisle every 20 seats', () => {
    // 136 slots -> 6 blocks of 22 = 132 slots, 4 left over
    expect(seatsInRow(68, 20)).toBe(124)
  })

  it('does not add an aisle at the very end of a row', () => {
    // 10 m = 20 slots = exactly one block of 20 seats
    expect(seatsInRow(10, 20)).toBe(20)
    // 11 m = 22 slots = 20 seats + aisle, no room for more
    expect(seatsInRow(11, 20)).toBe(20)
    // 11.5 m = 23 slots = 20 seats + aisle + 1 seat
    expect(seatsInRow(11.5, 20)).toBe(21)
  })

  it('loses more seats when aisles are more frequent', () => {
    expect(seatsInRow(105, 10)).toBeLessThan(seatsInRow(105, 20))
  })

  it('ignores a partial seat at the end', () => {
    expect(seatsInRow(1.4, 20)).toBe(2)
  })

  it('returns 0 for an empty row', () => {
    expect(seatsInRow(0, 20)).toBe(0)
  })
})

describe('rowLength', () => {
  it('uses the field length for east/west and the width for north/south', () => {
    const tier = baseTier()
    expect(rowLength({ kind: 'side', side: 'east' }, tier, field, 0)).toBe(105)
    expect(rowLength({ kind: 'side', side: 'north' }, tier, field, 7)).toBe(68)
  })

  it('makes corner rows longer the further they are from the field', () => {
    const tier = baseTier()
    const corner = { kind: 'corner' as const, corner: 'ne' as const }
    // radius of the first row: 8 + 0.5 * 0.8 = 8.4 m
    expect(rowLength(corner, tier, field, 0)).toBeCloseTo((8.4 * Math.PI) / 2)
    expect(rowLength(corner, tier, field, 10)).toBeGreaterThan(rowLength(corner, tier, field, 0))
  })
})

describe('sectionCapacity', () => {
  it('counts a straight side: 25 rows of 192 seats', () => {
    const tier = baseTier()
    expect(sectionCapacity(findSection(tier, 'tier-0-east'), tier, field)).toBe(25 * 192)
  })

  it('counts a corner by adding up its growing arcs, with straight (radial) aisles', () => {
    const tier = baseTier()
    const corner = { ...findSection(tier, 'tier-0-ne'), enabled: true }
    // The same number of equal blocks in every row, chosen on the longest (last) row.
    const longest = ((tier.setback + (tier.rows - 0.5) * tier.rowDepth) * Math.PI) / 2
    const rule = { kind: 'radial' as const, blocks: radialBlocks(longest, tier.aisleEvery, SEAT_WIDTH) }
    let expected = 0
    for (let row = 0; row < tier.rows; row++) {
      const radius = tier.setback + (row + 0.5) * tier.rowDepth
      expected += legRow((radius * Math.PI) / 2, SEAT_WIDTH, tier.aisleEvery, rule).seats.length
    }
    expect(sectionCapacity(corner, tier, field)).toBe(expected)
    expect(expected).toBeGreaterThan(0)
  })

  it('returns 0 for a disabled section', () => {
    const tier = baseTier()
    const east = { ...findSection(tier, 'tier-0-east'), enabled: false }
    expect(sectionCapacity(east, tier, field)).toBe(0)
  })
})

describe('tierCapacity / computeCapacity', () => {
  it('gives 15,800 seats for the default stadium', () => {
    // 2 sides x 25 x 192 + 2 ends x 25 x 124
    expect(computeCapacity(createDefaultSpec())).toBe(15800)
  })

  it('returns 0 for a tier with every section disabled', () => {
    const tier = baseTier()
    tier.sections = tier.sections.map((s) => ({ ...s, enabled: false }))
    expect(tierCapacity(tier, field)).toBe(0)
  })

  it('grows when the corners are enabled', () => {
    const spec = createDefaultSpec()
    const before = computeCapacity(spec)
    spec.tiers[0].sections = spec.tiers[0].sections.map((s) => ({ ...s, enabled: true }))
    expect(computeCapacity(spec)).toBeGreaterThan(before)
  })

  it('returns 0 for a stadium with no tiers', () => {
    expect(computeCapacity({ ...createDefaultSpec(), tiers: [] })).toBe(0)
  })
})

describe('stacked tiers', () => {
  it('uses the resolved position of an upper tier for its corners', () => {
    const spec = createDefaultSpec()
    const lower = spec.tiers[0]
    const upper: Tier = {
      ...lower,
      id: 'tier-1',
      level: 1,
      setback: 0,
      baseHeight: 2.5,
      sections: lower.sections.map((s) => ({ ...s, id: s.id.replace('tier-0', 'tier-1'), enabled: s.placement.kind === 'corner' })),
    }
    spec.tiers = [lower, upper]
    // The upper corners start 28 m out (where the lower tier ends), not 0 m:
    // so they hold more seats than the same corners placed at setback 0 would.
    const upperAtFieldLine = tierCapacity(upper, spec.field)
    expect(computeCapacity(spec)).toBeGreaterThan(15800 + upperAtFieldLine)
  })
})
