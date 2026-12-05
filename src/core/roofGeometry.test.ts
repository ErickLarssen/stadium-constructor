import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import {
  BACK_WALL_THICKNESS,
  buildSectionRoofGeometry,
  buildSectionRoofParts,
  PARTIAL_ROOF_FRACTION,
  ROOF_CLEARANCE,
  ROOF_FRONT_OVERHANG,
  ROOF_THICKNESS,
  roofSpan,
  sectionRoofCoverage,
  stadiumRoofSpans,
} from './roofGeometry'
import { createDefaultSpec, type SectionPlacement } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'

const east: SectionPlacement = { kind: 'side', side: 'east' }
const ne: SectionPlacement = { kind: 'corner', corner: 'ne' }

const defaultSpec = createDefaultSpec()
const oneTier = resolveTiers(defaultSpec.tiers) // setback 8, back edge 28 m, top step 10.6 m
const large = createLargeStadiumSpec()
const threeTiers = resolveTiers(large.tiers)

describe('roofSpan', () => {
  it('returns nothing when there is no roof', () => {
    expect(roofSpan(oneTier, east, 'none')).toBeNull()
  })

  it('returns nothing over a section with no stands (default corners are off)', () => {
    expect(roofSpan(oneTier, ne, 'full')).toBeNull()
  })

  it('sits ROOF_CLEARANCE above the top step, over the back edge of the stand', () => {
    const span = roofSpan(oneTier, east, 'full')!
    expect(span.dBack).toBeCloseTo(28)
    expect(span.standTop).toBeCloseTo(10.6)
    expect(span.heightBack).toBeCloseTo(10.6 + ROOF_CLEARANCE)
  })

  it('full: reaches past the first row', () => {
    const span = roofSpan(oneTier, east, 'full')!
    expect(span.dFront).toBeCloseTo(8 - ROOF_FRONT_OVERHANG)
  })

  it('partial: covers only the back half', () => {
    const full = roofSpan(oneTier, east, 'full')!
    const partial = roofSpan(oneTier, east, 'partial')!
    expect(partial.dBack).toBeCloseTo(full.dBack)
    expect(partial.dBack - partial.dFront).toBeCloseTo((full.dBack - full.dFront) * PARTIAL_ROOF_FRACTION)
  })

  it('rises toward the field', () => {
    const span = roofSpan(oneTier, east, 'full')!
    expect(span.heightFront).toBeGreaterThan(span.heightBack)
  })

  it('covers all the stacked tiers: back over the top tier, front over the lowest one', () => {
    const span = roofSpan(threeTiers, east, 'full')!
    const top = threeTiers[2]
    expect(span.dBack).toBeCloseTo(tierBackEdge(top))
    expect(span.standTop).toBeCloseTo(tierTopHeight(top))
    expect(span.dFront).toBeCloseTo(threeTiers[0].setback - ROOF_FRONT_OVERHANG)
  })

  it('only counts the tiers turned on in that section', () => {
    // Turn the east side off in the top tier: the roof drops to the middle tier.
    const tiers = threeTiers.map((tier) =>
      tier.level !== 2
        ? tier
        : { ...tier, sections: tier.sections.map((s) => (s.id === `${tier.id}-east` ? { ...s, enabled: false } : s)) },
    )
    const span = roofSpan(tiers, east, 'full')!
    expect(span.standTop).toBeCloseTo(tierTopHeight(threeTiers[1]))
  })

  it('never reaches past the field line', () => {
    const closeTier = resolveTiers([{ ...defaultSpec.tiers[0], setback: 0.5 }])
    expect(roofSpan(closeTier, east, 'full')!.dFront).toBe(0)
  })
})

describe('stadiumRoofSpans', () => {
  it('gives one piece per section with stands', () => {
    expect(stadiumRoofSpans(oneTier, 'full')).toHaveLength(4) // 4 sides, corners off
    expect(stadiumRoofSpans(threeTiers, 'full')).toHaveLength(8) // closed stadium
    expect(stadiumRoofSpans(threeTiers, 'none')).toHaveLength(0)
  })
})

describe('buildSectionRoofGeometry', () => {
  const field = defaultSpec.field

  it('builds a side roof over the whole side, from the stand top up to the slab', () => {
    const span = roofSpan(oneTier, east, 'full')!
    const mesh = buildSectionRoofGeometry(east, span, field)
    const { min, max } = meshBounds(mesh)
    expect(min[0]).toBeCloseTo(-52.5)
    expect(max[0]).toBeCloseTo(52.5)
    expect(min[1]).toBeCloseTo(span.standTop) // the back wall starts at the top step
    expect(max[1]).toBeCloseTo(span.heightFront + ROOF_THICKNESS)
    expect(min[2]).toBeCloseTo(span.dFront)
    expect(max[2]).toBeCloseTo(span.dBack + BACK_WALL_THICKNESS)
    expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
  })

  it('builds a corner roof as a quarter ring with faces pointing outward', () => {
    const span = roofSpan(threeTiers, ne, 'partial')!
    const mesh = buildSectionRoofGeometry(ne, span, field)
    expect(mesh.positions.length).toBeGreaterThan(0)
    expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
  })
})

describe('buildSectionRoofParts', () => {
  it('splits a roof piece into the slab and the back wall', () => {
    const span = roofSpan(oneTier, east, 'full')!
    const parts = buildSectionRoofParts(east, span, defaultSpec.field)
    const wall = meshBounds(parts.backWall)
    expect(wall.min[1]).toBeCloseTo(span.standTop)
    expect(wall.max[1]).toBeCloseTo(span.heightBack)
    expect(meshBounds(parts.slab).min[1]).toBeCloseTo(span.heightBack)
    const whole = buildSectionRoofGeometry(east, span, defaultSpec.field)
    expect(parts.slab.positions.length + parts.backWall.positions.length).toBe(whole.positions.length)
  })
})

describe('roof per section', () => {
  it('a section with its own coverage wins over the whole-stadium one', () => {
    const spans = stadiumRoofSpans(threeTiers, { coverage: 'full', sectionCoverage: { south: 'none', north: 'partial' } })
    const keys = spans.map(({ placement }) => (placement.kind === 'side' ? placement.side : placement.corner))
    expect(keys).not.toContain('south')
    expect(spans).toHaveLength(7)
    const north = spans.find(({ placement }) => placement.kind === 'side' && placement.side === 'north')!
    expect(north.span.dFront).toBeCloseTo(roofSpan(threeTiers, { kind: 'side', side: 'north' }, 'partial')!.dFront)
  })

  it('an open stadium can still cover one section', () => {
    const spans = stadiumRoofSpans(threeTiers, { coverage: 'none', sectionCoverage: { east: 'full' } })
    expect(spans).toHaveLength(1)
    expect(sectionRoofCoverage({ coverage: 'none', sectionCoverage: { east: 'full' } }, east)).toBe('full')
  })
})
