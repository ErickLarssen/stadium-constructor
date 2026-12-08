// Phase 26, step 3: an override on a lower tier, with the tiers above standing on it.
import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { stadiumRoofSpans } from './roofGeometry'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan, tierSectionPlan } from './sectionPlan'
import { placementKey, type Corner, type SectionOverride, type StadiumShape, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { createLargeStadiumSpec } from './testStadiums'
import { CORNER_SIDES, transitionFrame, type TransitionSlice } from './transitionCorner'
import { OVERHANG_THICKNESS, resolveTiers, tierAt, tierBackEdge, tierTopHeight, type ResolvedTier } from './tierLayout'
import { vomitoryBand } from './vomitoryGeometry'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'oval']
const CORNERS: Corner[] = ['ne', 'nw', 'sw', 'se']
const EAST = { kind: 'side', side: 'east' } as const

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

/**
 * Large stadium (3 tiers) with every tier different somewhere:
 * lower tier deeper at the east and shorter at the west; middle tier hanging over the lower one, with
 * boxes, and steeper at the north; top tier shorter at the south.
 */
function stackStadium(shape: StadiumShape = 'rounded'): StadiumSpec {
  let spec = createLargeStadiumSpec()
  spec = {
    ...spec,
    layout: { ...spec.layout, shape },
    tiers: spec.tiers.map((t) => (t.level === 1 ? { ...t, setback: -4, boxes: { style: 'glass' as const, placement: 'all' as const } } : t)),
  }
  spec = withOverrides(spec, 'tier-0', { east: { rows: 35 }, west: { rows: 15, setback: 4 } })
  spec = withOverrides(spec, 'tier-1', { north: { rake: 'progressive', topRiserHeight: 0.7 } })
  spec = withOverrides(spec, 'tier-2', { south: { rows: 12 } })
  return spec
}

const byId = (tiers: ResolvedTier[], id: string) => tiers.find((t) => t.id === id)!

function drawnSeats(spec: StadiumSpec): number {
  const layout = resolvePlanLayout(spec)
  let drawn = 0
  for (const tier of resolveTiers(spec.tiers)) {
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout).length / MATRIX_SIZE
    }
  }
  return drawn
}

/** Floor height of a ramp at distance d (the row d falls in; rows that are gone keep the last row's height). */
function topAt(slice: TransitionSlice, rowDepth: number, d: number): number {
  const whole = Math.max(0, Math.ceil(slice.rows) - 1)
  const k = Math.min(whole, Math.max(0, Math.floor((d - slice.setback) / rowDepth)))
  return slice.tops[k]
}

/** The smallest free height under the hanging part of the upper ramp, over the lower ramp's rows. */
function clearance(lower: TransitionSlice, upper: TransitionSlice, lowerDepth: number, upperDepth: number): number {
  const lowerBack = lower.setback + lower.rows * lowerDepth
  const end = Math.min(upper.supportFrom, lowerBack)
  let least = Number.POSITIVE_INFINITY
  for (let d = upper.setback; d < end; d += 0.05) {
    least = Math.min(least, topAt(upper, upperDepth, d) - OVERHANG_THICKNESS - topAt(lower, lowerDepth, d))
  }
  return least
}

describe('tiers above a different side (phase 26, step 3)', () => {
  it('an override on the lower tier counts, and the tiers above stand on it at that side', () => {
    const base = createLargeStadiumSpec()
    const spec = withOverrides(base, 'tier-0', { east: { rows: 35 } })
    const tiers = resolveTiers(spec.tiers)
    const plain = resolveTiers(base.tiers)
    const lowerEast = tierAt(byId(tiers, 'tier-0'), EAST)
    expect(lowerEast.rows).toBe(35)
    for (const id of ['tier-1', 'tier-2']) {
      const here = tierAt(byId(tiers, id), EAST)
      const usual = byId(plain, id)
      const below = id === 'tier-1' ? lowerEast : tierAt(byId(tiers, 'tier-1'), EAST)
      const usualBelow = id === 'tier-1' ? byId(plain, 'tier-0') : byId(plain, 'tier-1')
      // Same place relative to the tier below as on a plain side: right behind it, the same gap above it.
      expect(here.setback - tierBackEdge(below)).toBeCloseTo(usual.setback - tierBackEdge(usualBelow), 9)
      expect(here.baseHeight - tierTopHeight(below)).toBeCloseTo(usual.baseHeight - tierTopHeight(usualBelow), 9)
      expect(here.setback).toBeGreaterThan(usual.setback)
      // The other straight sides are untouched; the corners next to the east are ramps.
      expect(tierAt(byId(tiers, id), { kind: 'side', side: 'west' })).toBe(byId(tiers, id))
      expect(tierAt(byId(tiers, id), { kind: 'corner', corner: 'ne' }).transition).toBeDefined()
      expect(tierAt(byId(tiers, id), { kind: 'corner', corner: 'nw' }).transition).toBeUndefined()
    }
    expect(computeCapacity(spec)).toBeGreaterThan(computeCapacity(base))
  })

  it.each(SHAPES)('drawn seats = capacity with every tier different somewhere (%s)', (shape) => {
    const spec = stackStadium(shape)
    expect(drawnSeats(spec)).toBe(computeCapacity(spec))
  })

  it.each(SHAPES)('in the corners, the tier above never goes into the rows below (%s)', (shape) => {
    const spec = stackStadium(shape)
    const layout = resolvePlanLayout(spec)
    const tiers = resolveTiers(spec.tiers)
    for (const corner of CORNERS) {
      const placement = { kind: 'corner', corner } as const
      const path = sectionPlan(placement, layout, spec.field).path
      for (const [lowerId, upperId] of [['tier-0', 'tier-1'], ['tier-1', 'tier-2']]) {
        const lower = tierAt(byId(tiers, lowerId), placement)
        const upper = tierAt(byId(tiers, upperId), placement)
        if (!lower.transition || !upper.transition) continue
        const lowerSlices = transitionFrame(lower.transition, path).slices
        const upperSlices = transitionFrame(upper.transition, path).slices
        expect(upperSlices).toHaveLength(lowerSlices.length)
        // No worse than at the two sides the corner joins (where it is the plain stack of tiers).
        const sides = [0, lowerSlices.length - 1].map((i) => clearance(lowerSlices[i], upperSlices[i], lower.rowDepth, upper.rowDepth))
        const least = Math.min(...sides)
        lowerSlices.forEach((slice, i) => {
          expect(clearance(slice, upperSlices[i], lower.rowDepth, upper.rowDepth)).toBeGreaterThanOrEqual(Math.min(least, 0.5) - 1e-6)
          // The upper ramp stands on the ground behind the lower ramp's back edge, never on its rows.
          expect(upperSlices[i].supportFrom).toBeGreaterThanOrEqual(slice.setback + slice.rows * lower.rowDepth - 1e-6)
        })
      }
    }
  })

  it.each(SHAPES)('the ends of every ramp, in every tier, meet the sides next to it (%s)', (shape) => {
    const spec = stackStadium(shape)
    const layout = resolvePlanLayout(spec)
    const world = (placement: Parameters<typeof sectionTransform>[0], p: [number, number]) =>
      applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])
    for (const tier of resolveTiers(spec.tiers)) {
      for (const corner of CORNERS) {
        const placement = { kind: 'corner', corner } as const
        const own = tierAt(tier, placement)
        if (!own.transition) continue
        const path = tierSectionPlan(placement, own, layout, spec.field).path
        for (const [index, side, end] of [
          [0, CORNER_SIDES[corner][0], own.transition.from],
          [-1, CORNER_SIDES[corner][1], own.transition.to],
        ] as const) {
          for (const [canonical, real] of [
            [own.setback, end.setback],
            [tierBackEdge(own), tierBackEdge(end)],
          ]) {
            const points = path(canonical)
            const [x, , z] = world(placement, points[index < 0 ? points.length - 1 : index])
            const sidePlacement = { kind: 'side', side } as const
            const sidePoints = sectionPlan(sidePlacement, layout, spec.field).path(real)
            const gap = Math.min(
              ...[sidePoints[0], sidePoints[sidePoints.length - 1]].map((p) => world(sidePlacement, p)).map(([sx, , sz]) => Math.hypot(sx - x, sz - z)),
            )
            expect(gap).toBeLessThan(0.01)
          }
        }
      }
    }
  })

  it('boxes, vomitories and the roof follow the side where the tier below changed', () => {
    const base = stackStadium()
    const spec = {
      ...base,
      tiers: base.tiers.map((t) => (t.level === 1 ? { ...t, vomitories: true as const } : t)),
      roof: { ...base.roof, coverage: 'full' as const },
    }
    const tiers = resolveTiers(spec.tiers)
    const lowerEast = tierAt(byId(tiers, 'tier-0'), EAST)
    const middleEast = tierAt(byId(tiers, 'tier-1'), EAST)
    // The boxes start right behind the deeper lower tier, under the middle tier.
    expect(middleEast.boxBand?.from).toBeCloseTo(tierBackEdge(lowerEast), 9)
    expect(middleEast.boxBand?.floor).toBeCloseTo(tierTopHeight(lowerEast), 9)
    // The vomitories of the middle tier are cut where its rows are at that side.
    const band = vomitoryBand(middleEast)
    expect(band).toBeDefined()
    expect(band!.from).toBeGreaterThanOrEqual(middleEast.setback - 1e-9)
    expect(band!.to).toBeLessThanOrEqual(tierBackEdge(middleEast) + 1e-9)
    // The roof reaches the front of the lowest tier there and starts at the back of the top one.
    const span = stadiumRoofSpans(tiers, spec.roof, resolvePlanLayout(spec)).find((s) => placementKey(s.placement) === 'east')!.span
    const plain = stadiumRoofSpans(resolveTiers(createLargeStadiumSpec().tiers), spec.roof, resolvePlanLayout(spec)).find(
      (s) => placementKey(s.placement) === 'east',
    )!.span
    expect(span).not.toEqual(plain)
    expect(JSON.stringify(span)).not.toMatch(/NaN|null/)
  })
})
