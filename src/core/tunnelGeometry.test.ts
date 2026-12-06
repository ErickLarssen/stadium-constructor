import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'
import {
  buildSectionTunnelParts,
  isTunnelSection,
  TUBE_STOP,
  TUNNEL_HEIGHT,
  TUNNEL_SLAB,
  TUNNEL_WIDTH,
  tunnelGap,
  tunnelGapWidth,
  tunnelRows,
} from './tunnelGeometry'

const west = { kind: 'side', side: 'west' } as const
const north = { kind: 'side', side: 'north' } as const

function withTunnel(kind: 'fixed' | 'retractable', position: 'side' | 'end', shape: StadiumShape = 'rounded', booths = false): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.tiers = spec.tiers.map((tier) =>
    tier.level === 0 ? { ...tier, tunnel: { kind, position }, ...(booths ? { broadcast: { booths: 10 } } : {}) } : tier,
  )
  return spec
}

describe('tunnel placement and seats', () => {
  it('comes out of the lower tier: west side or north end', () => {
    const tier = resolveTiers(withTunnel('fixed', 'side').tiers)[0]
    expect(isTunnelSection(tier, west)).toBe(true)
    expect(isTunnelSection(tier, north)).toBe(false)
    const end = resolveTiers(withTunnel('fixed', 'end').tiers)[0]
    expect(isTunnelSection(end, north)).toBe(true)
    expect(isTunnelSection(end, west)).toBe(false)
  })

  it('takes the front rows lower than its roof; none when the stand starts high', () => {
    const tier = resolveTiers(withTunnel('fixed', 'side').tiers)[0]
    const rows = tunnelRows(tier)
    expect(rows).toBeGreaterThan(0)
    const gap = tunnelGap(tier, west)!
    expect(gap.to).toBeCloseTo(tier.setback + rows * tier.rowDepth)
    expect(gap.width).toBe(tunnelGapWidth())
    expect(tunnelGap({ ...tier, baseHeight: TUNNEL_HEIGHT + TUNNEL_SLAB }, west)).toBeUndefined()
  })

  for (const shape of ['rounded', 'oval', 'square'] as StadiumShape[]) {
    for (const position of ['side', 'end'] as const) {
      it(`${shape} / ${position}: seats drawn = capacity, no seat in the tunnel, capacity drops`, () => {
        const spec = withTunnel('fixed', position, shape, true) // booths on the same side too
        const layout = resolvePlanLayout(spec)
        const tier = resolveTiers(spec.tiers)[0]
        for (const section of tier.sections) {
          if (!isSectionBuilt(section, layout)) continue
          const matrices = sectionSeatMatrices(section.placement, tier, spec.field, layout, section)
          expect(matrices.length / MATRIX_SIZE).toBe(sectionCapacity(section, tier, spec.field, layout))
        }
        const placement = position === 'side' ? west : north
        const section = tier.sections.find((s) => JSON.stringify(s.placement) === JSON.stringify(placement))
        if (!section || !isSectionBuilt(section, layout)) return
        const gap = tunnelGap(tier, placement)!
        const matrices = sectionSeatMatrices(placement, tier, spec.field, layout, section)
        if (shape === 'rounded') {
          for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
            const [x, , z] = seatPosition(matrices, i)
            if (z < gap.to) expect(Math.abs(x)).toBeGreaterThan(TUNNEL_WIDTH / 2)
          }
        }
        const plain = createLargeStadiumSpec()
        plain.layout = { ...plain.layout, shape }
        plain.tiers = plain.tiers.map((t) => (t.level === 0 ? { ...t, broadcast: { booths: 10 } } : t))
        expect(computeCapacity(spec)).toBeLessThan(computeCapacity(plain))
      })
    }
  }
})

describe('tunnel geometry', () => {
  it('fixed: walls and roof as tall as the tunnel; faces outward; no tube', () => {
    const spec = withTunnel('fixed', 'side')
    const tier = resolveTiers(spec.tiers)[0]
    const parts = buildSectionTunnelParts(west, tier, spec.field, resolvePlanLayout(spec))
    expect(allTrianglesFaceTheirNormals(parts.concrete)).toBe(true)
    expect(allTrianglesFaceTheirNormals(parts.dark)).toBe(true)
    expect(meshBounds(parts.concrete).max[1]).toBeCloseTo(TUNNEL_HEIGHT + TUNNEL_SLAB)
    expect(parts.tube.positions.length).toBe(0)
  })

  it('retractable: a folding tube toward the field that stops before the field line', () => {
    for (const shape of ['rounded', 'oval'] as StadiumShape[]) {
      const spec = withTunnel('retractable', 'side', shape)
      const tier = resolveTiers(spec.tiers)[0]
      const parts = buildSectionTunnelParts(west, tier, spec.field, resolvePlanLayout(spec))
      expect(parts.tube.positions.length).toBeGreaterThan(0)
      expect(allTrianglesFaceTheirNormals(parts.tube)).toBe(true)
      // Local frame of the section: z = distance from the field line (straight side).
      if (shape === 'rounded') expect(meshBounds(parts.tube).min[2]).toBeGreaterThanOrEqual(TUBE_STOP - 1e-6)
      expect(meshBounds(parts.tube).max[1]).toBeLessThanOrEqual(TUNNEL_HEIGHT + 1e-6)
    }
  })

  it('schema: only on the lower tier', () => {
    const spec = createDefaultSpec()
    spec.tiers[0] = { ...spec.tiers[0], tunnel: { kind: 'fixed', position: 'end' } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    const big = createLargeStadiumSpec()
    big.tiers = big.tiers.map((t) => (t.level === 1 ? { ...t, tunnel: { kind: 'fixed', position: 'side' } } : t))
    expect(stadiumSpecSchema.safeParse(big).success).toBe(false)
  })
})
