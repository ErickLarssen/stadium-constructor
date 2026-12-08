import { describe, expect, it } from 'vitest'
import { computeCapacity, sectionCapacity } from './capacity'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan, tierSectionPlan } from './sectionPlan'
import { placementKey, type Corner, type SectionOverride, type StadiumShape, type StadiumSpec } from './spec'
import { applyTransform, buildSectionStandParts, buildStepProfile, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt, tierBackEdge, tierTopHeight, type ResolvedTier } from './tierLayout'
import { buildSectionRoofParts, stadiumRoofSpans } from './roofGeometry'
import { rowCValues } from './viewQuality'
import { vomitoryBand } from './vomitoryGeometry'
import { isTunnelSection } from './tunnelGeometry'
import { CORNER_SIDES, densePath, sliceColumns, transitionFrame, transitionWeights } from './transitionCorner'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'oval']
const CORNERS: Corner[] = ['ne', 'nw', 'sw', 'se']

function withOverrides(spec: StadiumSpec, tierId: string, overrides: Record<string, SectionOverride>): StadiumSpec {
  return {
    ...spec,
    tiers: spec.tiers.map((tier) =>
      tier.id !== tierId
        ? tier
        : { ...tier, sections: tier.sections.map((s) => (overrides[placementKey(s.placement)] ? { ...s, override: overrides[placementKey(s.placement)] } : s)) },
    ),
  }
}

/** Large stadium in a shape, its top tier with different east (deeper, closer) and north (shorter, by the view) sides. */
function rampStadium(shape: StadiumShape): { spec: StadiumSpec; top: ResolvedTier } {
  let spec = createLargeStadiumSpec()
  spec = { ...spec, layout: { ...spec.layout, shape } }
  const topId = [...spec.tiers].sort((a, b) => b.level - a.level)[0].id
  spec = withOverrides(spec, topId, {
    east: { rows: 30, setback: 0 },
    north: { rows: 8, rake: 'cvalue', cValue: 120, setback: 4 },
  })
  return { spec, top: resolveTiers(spec.tiers).find((t) => t.id === topId)! }
}

const world = (spec: StadiumSpec, placement: Parameters<typeof sectionTransform>[0], p: [number, number]) =>
  applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])

describe('transition corners (phase 26, step 2)', () => {
  it.each(SHAPES)('each end of a ramp is exactly its side: profile and plan (%s)', (shape) => {
    const { spec, top } = rampStadium(shape)
    const layout = resolvePlanLayout(spec)
    for (const corner of CORNERS) {
      const placement = { kind: 'corner', corner } as const
      const own = tierAt(top, placement)
      if (!own.transition) continue
      const frame = transitionFrame(own.transition, sectionPlan(placement, layout, spec.field).path)
      const ends = [
        { i: 0, side: CORNER_SIDES[corner][0], tier: own.transition.from },
        { i: frame.slices.length - 1, side: CORNER_SIDES[corner][1], tier: own.transition.to },
      ]
      for (const { i, side, tier } of ends) {
        // Same steps: every row of the side is covered by the columns of its row, at the same height.
        const columns = sliceColumns(frame.slices[i], own.rowDepth)
        buildStepProfile(tier).forEach((step, k) => {
          const pieces = columns.slice(k * 4, k * 4 + 4)
          expect(pieces[0].dStart).toBeCloseTo(step.dStart, 9)
          expect(pieces[3].dEnd).toBeCloseTo(step.dEnd, 9)
          for (const piece of pieces) expect(piece.top).toBeCloseTo(step.y, 9)
        })
        // Same place: the ramp's point at a distance d is the end of the side's row at d.
        const sidePlacement = { kind: 'side', side } as const
        for (const d of [tier.setback, tier.setback + tier.rows * tier.rowDepth]) {
          const [x, , z] = world(spec, placement, frame.point(d, i))
          const sideEnds = sectionPlan(sidePlacement, layout, spec.field)
            .path(d)
            .filter((_, k, all) => k === 0 || k === all.length - 1)
            .map((p) => world(spec, sidePlacement, p))
          const gap = Math.min(...sideEnds.map(([sx, , sz]) => Math.hypot(sx - x, sz - z)))
          expect(gap).toBeLessThan(0.01)
        }
      }
    }
  })

  it.each(SHAPES)('seats drawn = capacity with ramps (%s)', (shape) => {
    const { spec } = rampStadium(shape)
    const layout = resolvePlanLayout(spec)
    let drawn = 0
    let ramps = 0
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const own = tierAt(tier, section.placement)
        if (own.transition) ramps++
        const seats = sectionSeatMatrices(section.placement, own, spec.field, layout).length / MATRIX_SIZE
        expect(seats).toBe(sectionCapacity(section, own, spec.field, layout))
        drawn += seats
      }
    }
    expect(ramps).toBe(3) // ne (east-north), se (south-east), nw (north-west)
    expect(drawn).toBe(computeCapacity(spec))
  })

  it('the extra rows of the deeper side only go part of the way, and seats sit on their step', () => {
    const { spec, top } = rampStadium('rounded')
    const layout = resolvePlanLayout(spec)
    const placement = { kind: 'corner', corner: 'se' } as const // south (tier) -> east (30 rows)
    const own = tierAt(top, placement)
    expect(own.rows).toBe(30)
    const plan = tierSectionPlan(placement, own, layout, spec.field)
    const legAt = (k: number) => plan.seatLegs(own.setback + (k + 0.5) * own.rowDepth)
    const first = legAt(0)[0]
    const last = legAt(29)[0]
    expect(first.kind).toBe('polyline')
    expect(last.kind).toBe('polyline')
    if (first.kind !== 'polyline' || last.kind !== 'polyline') return
    // The last row starts partway along the corner and ends at the east side.
    expect(last.points.length).toBeLessThan(first.points.length)
    const seats = sectionSeatMatrices(placement, own, spec.field, layout)
    const tops = buildStepProfile(own.transition!.to).map((s) => s.y).concat(buildStepProfile(own.transition!.from).map((s) => s.y))
    for (let i = 0; i < seats.length / MATRIX_SIZE; i++) {
      const y = seats[i * MATRIX_SIZE + 13]
      expect(y).toBeGreaterThanOrEqual(Math.min(...tops) - 1e-6)
      expect(y).toBeLessThanOrEqual(Math.max(...tops) + 1e-6)
    }
  })

  it('the concrete of a ramp is a clean mesh (no NaN, faces with length-1 normals)', () => {
    const { spec, top } = rampStadium('oval')
    const layout = resolvePlanLayout(spec)
    const placement = { kind: 'corner', corner: 'ne' } as const
    const parts = buildSectionStandParts(placement, tierAt(top, placement), spec.field, layout)
    for (const mesh of [parts.steps, parts.frontWall, parts.backWall]) {
      expect(mesh.positions.length).toBeGreaterThan(0)
      expect(mesh.positions.every(Number.isFinite)).toBe(true)
      for (let i = 0; i < mesh.normals.length; i += 3) {
        expect(Math.hypot(mesh.normals[i], mesh.normals[i + 1], mesh.normals[i + 2])).toBeCloseTo(1, 4)
      }
    }
  })

  it('weights go from 0 to 1, eased, along every corner path', () => {
    const { spec } = rampStadium('square')
    const layout = resolvePlanLayout(spec)
    const path = densePath(sectionPlan({ kind: 'corner', corner: 'ne' }, layout, spec.field).path)
    const weights = transitionWeights(path, 20)
    expect(weights.length).toBeGreaterThanOrEqual(25)
    expect(weights[0]).toBe(0)
    expect(weights[weights.length - 1]).toBeCloseTo(1, 12)
    for (let i = 1; i < weights.length; i++) expect(weights[i]).toBeGreaterThanOrEqual(weights[i - 1])
    // Eased: the first step is smaller than a straight share would be.
    expect(weights[1]).toBeLessThan(1 / (weights.length - 1))
  })

  describe('around the ramp (step 2b)', () => {
    it.each(SHAPES)('the canonical back edge is moved onto the ramp: it meets both sides (%s)', (shape) => {
      const { spec, top } = rampStadium(shape)
      const layout = resolvePlanLayout(spec)
      for (const corner of CORNERS) {
        const placement = { kind: 'corner', corner } as const
        const own = tierAt(top, placement)
        if (!own.transition) continue
        const path = tierSectionPlan(placement, own, layout, spec.field).path
        for (const [index, side, tier] of [
          [0, CORNER_SIDES[corner][0], own.transition.from],
          [-1, CORNER_SIDES[corner][1], own.transition.to],
        ] as const) {
          for (const [canonical, real] of [
            [own.setback, tier.setback],
            [tierBackEdge(own), tierBackEdge(tier)],
            [tierBackEdge(own) + 2, tierBackEdge(tier) + 2],
          ]) {
            const points = path(canonical)
            const [x, , z] = world(spec, placement, points[index < 0 ? points.length - 1 : index])
            const sidePlacement = { kind: 'side', side } as const
            const ends = sectionPlan(sidePlacement, layout, spec.field).path(real)
            const gap = Math.min(...[ends[0], ends[ends.length - 1]].map((p) => world(spec, sidePlacement, p)).map(([sx, , sz]) => Math.hypot(sx - x, sz - z)))
            expect(gap).toBeLessThan(0.01)
          }
        }
      }
    })

    it('the canonical tier reaches the higher side top, so walls and stairs are never below the ramp', () => {
      const { top } = rampStadium('rounded')
      const own = tierAt(top, { kind: 'corner', corner: 'se' })
      expect(tierTopHeight(own)).toBeCloseTo(Math.max(tierTopHeight(own.transition!.from), tierTopHeight(own.transition!.to)), 9)
    })

    it.each(['flat', 'metal', 'arch', 'membrane'] as const)('the roof of a ramp goes from one side roof to the other (%s)', (style) => {
      const { spec: base } = rampStadium('rounded')
      const spec = { ...base, roof: { ...base.roof, coverage: 'full' as const, style } }
      const layout = resolvePlanLayout(spec)
      const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
      const spanAt = (key: string) => spans.find((s) => placementKey(s.placement) === key)!.span
      const ne = spanAt('ne')
      expect(ne.ramp).toBeDefined()
      const strip = ({ ramp: _r, ...rest }: typeof ne) => rest
      expect(strip(ne.ramp!.from)).toEqual(strip(spanAt('east')))
      expect(strip(ne.ramp!.to)).toEqual(strip(spanAt('north')))
      const parts = buildSectionRoofParts({ kind: 'corner', corner: 'ne' }, ne, spec.field, layout, style)
      expect(parts.slab.positions.length).toBeGreaterThan(0)
      expect(parts.backWall.positions.length).toBeGreaterThan(0)
      expect([...parts.slab.positions, ...parts.backWall.positions].every(Number.isFinite)).toBe(true)
    })

    it('no vomitories and no corner tunnel in a ramp; the view map takes the worse side', () => {
      const { top } = rampStadium('rounded')
      const own = tierAt(top, { kind: 'corner', corner: 'ne' })
      expect(vomitoryBand({ ...own, vomitories: true })).toBeUndefined()
      expect(isTunnelSection({ ...own, level: 0, tunnel: { kind: 'fixed', position: 'corner' } }, { kind: 'corner', corner: 'sw' })).toBe(false)
      const values = rowCValues(own)
      const a = rowCValues(own.transition!.from)
      const b = rowCValues(own.transition!.to)
      expect(values).toHaveLength(own.rows)
      values.forEach((v, k) => expect(v).toBe(Math.min(a[k] ?? Infinity, b[k] ?? Infinity)))
    })
  })
})
