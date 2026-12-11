import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { pointAtFraction } from './meshBuilder'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { buildSectionStandParts, buildStepProfile } from './standGeometry'
import { resolveTiers } from './tierLayout'
import {
  buildSectionTunnelParts,
  isTunnelSection,
  TUBE_STOP,
  TUNNEL_HEIGHT,
  TUNNEL_SLAB,
  TUNNEL_RAIL_HEIGHT,
  TUNNEL_TRENCH,
  TUNNEL_WIDTH,
  tunnelBack,
  tunnelCut,
  tunnelFraction,
  tunnelGap,
  tunnelLine,
  tunnelGapWidth,
  tunnelRows,
} from './tunnelGeometry'

const west = { kind: 'side', side: 'west' } as const
const north = { kind: 'side', side: 'north' } as const
const sw = { kind: 'corner', corner: 'sw' } as const

function withTunnel(kind: 'fixed' | 'retractable', position: 'side' | 'corner', shape: StadiumShape = 'rounded', booths = false): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.tiers = spec.tiers.map((tier) =>
    tier.level === 0 ? { ...tier, tunnel: { kind, position }, ...(booths ? { broadcast: { booths: 10 } } : {}) } : tier,
  )
  return spec
}

describe('tunnel placement and seats', () => {
  it('comes out of the lower tier: west side or the south-west corner', () => {
    const tier = resolveTiers(withTunnel('fixed', 'side').tiers)[0]
    expect(isTunnelSection(tier, west)).toBe(true)
    expect(isTunnelSection(tier, north)).toBe(false)
    const corner = resolveTiers(withTunnel('fixed', 'corner').tiers)[0]
    expect(isTunnelSection(corner, sw)).toBe(true)
    expect(isTunnelSection(corner, west)).toBe(false)
    expect(isTunnelSection(corner, { kind: 'corner', corner: 'ne' })).toBe(false)
  })

  it('old stadiums and links with the tunnel behind the goal open with it on the side', () => {
    const spec = createDefaultSpec() as unknown as { tiers: { tunnel?: unknown }[] }
    spec.tiers[0] = { ...spec.tiers[0], tunnel: { kind: 'fixed', position: 'end' } }
    const result = stadiumSpecSchema.safeParse(spec)
    expect(result.success).toBe(true)
    expect(result.success && result.data.tiers[0].tunnel).toEqual({ kind: 'fixed', position: 'side' })
  })

  for (const shape of ['rounded', 'square', 'oval'] as StadiumShape[]) {
    it(`${shape}: the diagonal trench runs along the corner's diagonal, on the stand`, () => {
      const spec = withTunnel('fixed', 'corner', shape)
      const layout = resolvePlanLayout(spec)
      const tier = resolveTiers(spec.tiers)[0]
      const plan = sectionPlan(sw, layout, spec.field)
      const line = tunnelLine(sw)
      for (const d of [tier.setback, tunnelBack(tier)]) {
        const points = plan.path(d)
        const { point } = pointAtFraction(points, tunnelFraction(points, line))
        // On the diagonal x = z of the corner's frame.
        expect(point[0]).toBeCloseTo(point[1], 4)
        expect(point[0]).toBeGreaterThan(0)
      }
      const parts = buildSectionTunnelParts(sw, tier, spec.field, layout)
      expect(allTrianglesFaceTheirNormals(parts.dark)).toBe(true)
      for (let i = 0; i < parts.dark.positions.length; i += 3) {
        // The mouth is square to the diagonal, centered on it.
        expect(Math.abs(parts.dark.positions[i] - parts.dark.positions[i + 2])).toBeLessThan(TUNNEL_WIDTH * Math.SQRT2)
      }
    })
  }

  it('takes the front rows lower than its roof; none when the stand starts high', () => {
    const tier = resolveTiers(withTunnel('fixed', 'side').tiers)[0]
    const rows = tunnelRows(tier)
    expect(rows).toBeGreaterThan(0)
    const gap = tunnelGap(tier, west)!
    expect(gap.to).toBeCloseTo(tier.setback + rows * tier.rowDepth)
    expect(gap.line?.half).toBe(tunnelGapWidth() / 2)
    expect(tunnelGap({ ...tier, baseHeight: TUNNEL_HEIGHT + TUNNEL_SLAB }, west)).toBeUndefined()
  })

  for (const shape of ['rounded', 'oval', 'square'] as StadiumShape[]) {
    for (const position of ['side', 'corner'] as const) {
      it(`${shape} / ${position}: seats drawn = capacity, no seat in the tunnel, capacity drops`, () => {
        const spec = withTunnel('fixed', position, shape, true) // booths on the same side too
        const layout = resolvePlanLayout(spec)
        const tier = resolveTiers(spec.tiers)[0]
        for (const section of tier.sections) {
          if (!isSectionBuilt(section, layout)) continue
          const matrices = sectionSeatMatrices(section.placement, tier, spec.field, layout, section)
          expect(matrices.length / MATRIX_SIZE).toBe(sectionCapacity(section, tier, spec.field, layout))
        }
        const placement = position === 'side' ? west : sw
        const section = tier.sections.find((s) => JSON.stringify(s.placement) === JSON.stringify(placement))
        if (!section || !isSectionBuilt(section, layout)) return
        const gap = tunnelGap(tier, placement)!
        const matrices = sectionSeatMatrices(placement, tier, spec.field, layout, section)
        if (shape === 'rounded') {
          for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
            const [x, , z] = seatPosition(matrices, i)
            // Distance to the tunnel line: plan x = 0 on the side, the diagonal x = z in the corner.
            const off = position === 'side' ? Math.abs(x) : Math.abs(x - z) / Math.SQRT2
            // Distance from the field line: z on the side; in the rounded corner, the radius around the field corner.
            const d = position === 'side' ? z : Math.hypot(x, z)
            if (d < gap.to) expect(off).toBeGreaterThan(TUNNEL_WIDTH / 2)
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
  it('fixed: a trench, nothing sticks out above the steps or in front of the stand; no tube', () => {
    const spec = withTunnel('fixed', 'side')
    const tier = resolveTiers(spec.tiers)[0]
    const parts = buildSectionTunnelParts(west, tier, spec.field, resolvePlanLayout(spec))
    expect(allTrianglesFaceTheirNormals(parts.concrete)).toBe(true)
    expect(allTrianglesFaceTheirNormals(parts.dark)).toBe(true)
    // Only the railing on the cut steps: never higher than the last cut row plus the railing.
    const steps = buildStepProfile(tier)
    const rows = tunnelRows(tier)
    expect(meshBounds(parts.concrete).max[1]).toBeLessThanOrEqual(steps[rows - 1].y + TUNNEL_RAIL_HEIGHT + 1e-6)
    // Local frame of the section: z = distance from the field line. Nothing in front of the stand.
    expect(meshBounds(parts.concrete).min[2]).toBeGreaterThanOrEqual(tier.setback - 1e-6)
    expect(meshBounds(parts.dark).min[2]).toBeGreaterThanOrEqual(tier.setback - 1e-6)
    // The mouth is at the back of the trench, under the first row above it.
    expect(meshBounds(parts.dark).max[2]).toBeCloseTo(tunnelBack(tier) - 0.02)
    expect(meshBounds(parts.dark).max[1]).toBeCloseTo(TUNNEL_HEIGHT)
    expect(steps[rows].y).toBeGreaterThanOrEqual(TUNNEL_HEIGHT + TUNNEL_SLAB)
    expect(parts.tube.positions.length).toBe(0)
  })

  it('the steps are cut down to the ground in the trench, and only there', () => {
    const spec = withTunnel('fixed', 'side')
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    const cut = tunnelCut(tier, west, sectionPlan(west, layout, spec.field).path)!
    expect(cut.floor).toBe(0)
    const steps = buildSectionStandParts(west, tier, spec.field, layout, [cut]).steps
    const plain = buildSectionStandParts(west, tier, spec.field, layout).steps
    const back = tunnelBack(tier)
    const inTrench = (mesh: typeof steps) => {
      let count = 0
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const [x, y, z] = [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]
        if (Math.abs(x) < TUNNEL_TRENCH / 2 - 0.05 && z > tier.setback + 0.05 && z < back - 0.05 && y > 0.01) count++
      }
      return count
    }
    expect(inTrench(steps)).toBe(0)
    // The walls of the trench: concrete standing at its two edges, from the ground up the cut steps.
    for (const sign of [-1, 1]) {
      let wall = 0
      for (let i = 0; i < steps.positions.length; i += 3) {
        const [x, y, z] = [steps.positions[i], steps.positions[i + 1], steps.positions[i + 2]]
        if (Math.abs(x - (sign * TUNNEL_TRENCH) / 2) < 1e-6 && z > tier.setback - 1e-6 && z < back + 1e-6 && y > 0.5) wall++
      }
      expect(wall).toBeGreaterThan(0)
    }
    // Elsewhere the stand is untouched: just as tall.
    expect(meshBounds(steps).max[1]).toBeCloseTo(meshBounds(plain).max[1])
    expect(tunnelCut(tier, { kind: 'side', side: 'east' }, sectionPlan(west, layout, spec.field).path)).toBeUndefined()
  })

  it('the rows by the trench keep their aisles: every seat lines up with a seat of the row behind', () => {
    const spec = withTunnel('fixed', 'side')
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
    const matrices = sectionSeatMatrices(west, tier, spec.field, layout, section)
    const back = tunnelBack(tier)
    const front: number[] = []
    const behind: number[] = []
    for (let i = 0; i < matrices.length / MATRIX_SIZE; i++) {
      const [x, , z] = seatPosition(matrices, i)
      if (z < tier.setback + tier.rowDepth) front.push(x)
      else if (z >= back && z < back + tier.rowDepth) behind.push(x)
    }
    expect(front.length).toBeGreaterThan(0)
    for (const x of front) {
      expect(Math.abs(x)).toBeGreaterThan(TUNNEL_TRENCH / 2)
      expect(behind.some((b) => Math.abs(b - x) < 1e-6)).toBe(true)
    }
    // Only the trench is missing: the front row has the seats of the row behind minus those in it.
    expect(front.length).toBe(behind.filter((x) => Math.abs(x) > TUNNEL_TRENCH / 2 + 0.3).length)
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
    spec.tiers[0] = { ...spec.tiers[0], tunnel: { kind: 'fixed', position: 'corner' } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    const big = createLargeStadiumSpec()
    big.tiers = big.tiers.map((t) => (t.level === 1 ? { ...t, tunnel: { kind: 'fixed', position: 'side' } } : t))
    expect(stadiumSpecSchema.safeParse(big).success).toBe(false)
  })
})
