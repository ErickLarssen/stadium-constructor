// Phase 28, step 1: the free plan (a closed curve through control points).
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { checkFeasibility } from './feasibility'
import { mirrorPartners, moveFreePoints } from './freePlan'
import { clampFreePoint, defaultFreePoints, FREE_POINT_COUNT, freeCurve, freeGoesRound, freeInwardBend, groundPoint } from './freePlan'
import { legPointAt, legRow, rowPieces, sectionAisleRules } from './rowLayout'
import { sectionRowGaps } from './rowGaps'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, legLength, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type SectionPlacement, type StadiumSpec } from './spec'
import { applyTransform, buildStepProfile, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { vomitoryBand } from './vomitoryGeometry'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'

const ORDER: SectionPlacement[] = [
  { kind: 'side', side: 'north' },
  { kind: 'corner', corner: 'ne' },
  { kind: 'side', side: 'east' },
  { kind: 'corner', corner: 'se' },
  { kind: 'side', side: 'south' },
  { kind: 'corner', corner: 'sw' },
  { kind: 'side', side: 'west' },
  { kind: 'corner', corner: 'nw' },
]

function freeOf(spec: StadiumSpec, points = defaultFreePoints(spec.field)): StadiumSpec {
  return { ...spec, layout: { ...spec.layout, shape: 'free', free: { points } } }
}

/** A free plan pushed out in the middle of the east side (a bulge) and pulled in on the west side. */
function crooked(spec: StadiumSpec): StadiumSpec {
  const points = defaultFreePoints(spec.field).map(([x, z]): [number, number] => {
    if (z > spec.field.width / 2 - 1e-9 && Math.abs(x) < spec.field.length / 3) return [x, z + 12]
    return [x * 1.05 + (z < 0 ? 0 : 0), z < 0 ? z - 2 : z]
  })
  return freeOf(spec, points)
}

function drawnSeats(spec: StadiumSpec): number {
  const layout = resolvePlanLayout(spec)
  let drawn = 0
  for (const tier of resolveTiers(spec.tiers)) {
    for (const section of tier.sections) {
      if (isSectionBuilt(section, layout)) drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout, section).length / MATRIX_SIZE
    }
  }
  return drawn
}

describe('free plan (phase 28, step 1)', () => {
  it('starts from 12 points round the field, going round once, never into it', () => {
    const spec = createDefaultSpec()
    const points = defaultFreePoints(spec.field)
    expect(points).toHaveLength(FREE_POINT_COUNT)
    const curve = freeCurve(points, spec.field)
    expect(freeGoesRound(curve)).toBe(true)
    const free = freeOf(spec)
    expect(stadiumSpecSchema.safeParse(free).success).toBe(true)
    expect(checkFeasibility(free).filter((r) => r.level === 'block')).toEqual([])
  })

  it('the starting curve holds about as many people as the rounded shape', () => {
    const spec = createLargeStadiumSpec()
    const rounded = { ...spec, layout: { ...spec.layout, shape: 'rounded' as const, track: { ...spec.layout.track, enabled: false } } }
    const free = freeOf(rounded)
    const ratio = computeCapacity(free) / computeCapacity(rounded)
    expect(ratio).toBeGreaterThan(0.9)
    expect(ratio).toBeLessThan(1.15)
  })

  it('drawn seats = capacity, also on a crooked curve', () => {
    for (const spec of [freeOf(createLargeStadiumSpec()), crooked(createLargeStadiumSpec())]) {
      expect(drawnSeats(spec)).toBe(computeCapacity(spec))
    }
  })

  it('the sections meet with no gap, at the front and at the back of every tier', () => {
    const spec = crooked(createLargeStadiumSpec())
    const layout = resolvePlanLayout(spec)
    const world = (placement: SectionPlacement, p: [number, number]) => applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])
    for (const tier of resolveTiers(spec.tiers)) {
      for (const d of [tier.setback, tier.setback + tier.rows * tier.rowDepth]) {
        ORDER.forEach((placement, i) => {
          const next = ORDER[(i + 1) % ORDER.length]
          const a = sectionPlan(placement, layout, spec.field).path(d)
          const b = sectionPlan(next, layout, spec.field).path(d)
          // Paths go by falling angle: this section starts where the next one (by growing angle) ends.
          const [ax, , az] = world(placement, a[0])
          const [bx, , bz] = world(next, b[b.length - 1])
          expect(Math.hypot(ax - bx, az - bz)).toBeLessThan(0.01)
        })
      }
    }
  })

  it('rows are level and the aisles stay in line from row to row', () => {
    const spec = crooked(createLargeStadiumSpec())
    const layout = resolvePlanLayout(spec)
    for (const tier of resolveTiers(spec.tiers)) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        const own = tierAt(tier, section.placement)
        const heights = buildStepProfile(own).map((step) => step.y)
        const matrices = sectionSeatMatrices(section.placement, own, spec.field, layout, section)
        for (let k = 0; k < matrices.length / MATRIX_SIZE; k++) {
          expect(Math.min(...heights.map((h) => Math.abs(h - matrices[k * MATRIX_SIZE + 13])))).toBeLessThan(1e-3)
        }
        // Aisles: at the same share of the row in every row (radial), so the steps never zigzag.
        const plan = sectionPlan(section.placement, layout, spec.field)
        const rules = sectionAisleRules(own, plan, section)
        const share = (k: number) => {
          const d = own.setback + (k + 0.5) * own.rowDepth
          return rowPieces(plan, { ...section, gaps: sectionRowGaps(own, section.placement) }, d, rules, own.aisleEvery, vomitoryBand(own)).flatMap((piece) => {
            const length = legLength(piece.leg)
            return legRow(length, piece.seatWidth, own.aisleEvery, piece.rule).aisles.map((s) => {
              void legPointAt
              return s / length
            })
          })
        }
        const first = share(0)
        const last = share(own.rows - 1)
        if (first.length === last.length) first.forEach((f, i) => expect(Math.abs(f - last[i])).toBeLessThan(0.03))
      }
    }
  })

  it('blocks: a curve into the field, and a curve bending inward tighter than the stadium is deep', () => {
    const spec = createLargeStadiumSpec()
    const into = defaultFreePoints(spec.field).map(([x, z]): [number, number] => (z > 0 && Math.abs(x) < 1 ? [x, 10] : [x, z]))
    expect(checkFeasibility(freeOf(spec, into)).some((r) => r.id === 'free-field' && r.level === 'block')).toBe(true)
    // A dent in the middle of the east side: two points pulled to the touchline, the one between them far in.
    const dent = defaultFreePoints(spec.field).map(([x, z]): [number, number] => (z > 0 && Math.abs(x) < 1 ? [x, z] : z > spec.field.width / 2 - 1e-9 ? [x, z + 25] : [x, z]))
    const dented = freeOf(spec, dent)
    const bend = freeInwardBend(resolvePlanLayout(dented).free!)
    expect(bend.radius).toBeLessThan(Infinity)
    expect(checkFeasibility(dented).some((r) => r.id === 'free-bend' && r.level === 'block')).toBe(true)
    // No false block on the starting curve or a gentle bulge.
    expect(checkFeasibility(crooked(spec)).some((r) => r.id.startsWith('free-'))).toBe(false)
  })

  it('share link round trip; going back to another shape keeps the points', () => {
    const spec = crooked(createDefaultSpec())
    const back = specFromLinkData(specToLinkData(spec))
    expect(back.ok && back.spec.layout).toEqual(spec.layout)
    const rounded = { ...spec, layout: { ...spec.layout, shape: 'rounded' as const } }
    expect(stadiumSpecSchema.safeParse(rounded).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, layout: { ...spec.layout, free: undefined } }).success).toBe(false)
  })

  it('a pointer ray meets the ground where it should (step 2); points stay within reach', () => {
    expect(groundPoint([0, 100, 0], [0, -1, 0])).toEqual([0, 0])
    const p = groundPoint([10, 50, -20], [0.6, -0.8, 0])!
    expect(p[0]).toBeCloseTo(10 + 37.5, 9)
    expect(p[1]).toBeCloseTo(-20, 9)
    expect(groundPoint([0, 10, 0], [1, 0.1, 0])).toBeNull()
    expect(clampFreePoint([250, -300], 200)).toEqual([200, -200])
  })

  it('symmetry (step 3): the right partners move; points on an axis stay on it; free moves one', () => {
    expect(mirrorPartners(1, 'sides')).toEqual([11])
    expect(mirrorPartners(1, 'ends')).toEqual([5])
    expect(mirrorPartners(1, 'both').sort((a, b) => a - b)).toEqual([5, 7, 11])
    expect(mirrorPartners(0, 'both')).toEqual([6])
    expect(mirrorPartners(1, undefined)).toEqual([])
    const start = defaultFreePoints({ length: 105, width: 68 })
    const free = moveFreePoints(start, 2, [30, 50])
    expect(free.filter((p, i) => p[0] !== start[i][0] || p[1] !== start[i][1])).toHaveLength(1)
    // A point on the north-south axis (slot 0) keeps z = 0 with side symmetry.
    expect(moveFreePoints(start, 0, [70, 9], 'sides')[0]).toEqual([70, 0])
    expect(moveFreePoints(start, 3, [9, 50], 'ends')[3]).toEqual([0, 50])
  })

  it('symmetry: a crooked curve becomes symmetric at the first drag, and so does the stadium', () => {
    const base = createLargeStadiumSpec()
    const crookedPoints = crooked(base).layout.free!.points
    const points = moveFreePoints(crookedPoints, 2, [crookedPoints[2][0], crookedPoints[2][1] + 3], 'both')
    for (let i = 0; i < FREE_POINT_COUNT; i++) {
      const [x, z] = points[i]
      const sidesMirror = points[(FREE_POINT_COUNT - i) % FREE_POINT_COUNT]
      const endsMirror = points[(FREE_POINT_COUNT / 2 - i + FREE_POINT_COUNT) % FREE_POINT_COUNT]
      expect(sidesMirror[0]).toBeCloseTo(x, 9)
      expect(sidesMirror[1]).toBeCloseTo(-z, 9)
      expect(endsMirror[0]).toBeCloseTo(-x, 9)
      expect(endsMirror[1]).toBeCloseTo(z, 9)
    }
    // Mirrored sections hold the same people.
    const spec = freeOf(base, points)
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    const seats = (placement: SectionPlacement) =>
      sectionSeatMatrices(placement, tierAt(tier, placement), spec.field, layout, tier.sections.find((s) => JSON.stringify(s.placement) === JSON.stringify(placement))).length
    expect(seats({ kind: 'side', side: 'east' })).toBe(seats({ kind: 'side', side: 'west' }))
    expect(seats({ kind: 'corner', corner: 'ne' })).toBe(seats({ kind: 'corner', corner: 'sw' }))
  })

  it('symmetry is kept in the link; old free plans without it stay free', () => {
    const spec = freeOf(createDefaultSpec())
    const withMirror = { ...spec, layout: { ...spec.layout, free: { ...spec.layout.free!, mirror: 'sides' as const } } }
    const back = specFromLinkData(specToLinkData(withMirror))
    expect(back.ok && back.spec.layout.free?.mirror).toBe('sides')
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(spec.layout.free?.mirror).toBeUndefined()
  })
})
