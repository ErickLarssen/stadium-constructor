// Phase 26 is done when a "D" stadium builds with no gaps and its capacity matches (ROADMAP).
import { describe, expect, it } from 'vitest'
import { placementBoxWall } from './boxWall'
import { computeCapacity } from './capacity'
import { checkFeasibility } from './feasibility'
import { stadiumRoofSpans } from './roofGeometry'
import { MATRIX_SIZE, sectionSeatMatrices } from './seatLayout'
import { isSectionBuilt, resolvePlanLayout, sectionPlan, tierSectionPlan } from './sectionPlan'
import { placementKey, type Corner, type SectionPlacement } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { createFromTemplate } from './templates'
import { resolveTiers, tierAt, tierBackEdge } from './tierLayout'
import { CORNER_SIDES } from './transitionCorner'

const spec = createFromTemplate('d-stand')
const layout = resolvePlanLayout(spec)
const tiers = resolveTiers(spec.tiers)
const EAST = { kind: 'side', side: 'east' } as const
const world = (placement: SectionPlacement, p: [number, number]) => applyTransform(sectionTransform(placement, spec.field), [p[0], 0, p[1]])

/** Smallest distance between the end points of two plan paths (world). */
function endGap(a: SectionPlacement, pa: [number, number][], b: SectionPlacement, pb: [number, number][]): number {
  const ends = (placement: SectionPlacement, points: [number, number][]) => [points[0], points[points.length - 1]].map((p) => world(placement, p))
  return Math.min(...ends(a, pa).flatMap(([x, , z]) => ends(b, pb).map(([bx, , bz]) => Math.hypot(bx - x, bz - z))))
}

describe('the "D" stadium (phase 26 done)', () => {
  it('has the flat side: a short stand, a wall of boxes, nothing above it', () => {
    const wall = placementBoxWall(tiers, EAST, layout)
    expect(wall?.floors).toHaveLength(3)
    for (const tier of tiers.filter((t) => t.level > 0)) {
      expect(tier.sections.some((s) => placementKey(s.placement) === 'east' && isSectionBuilt(s, layout))).toBe(false)
    }
  })

  it('drawn seats = capacity', () => {
    let drawn = 0
    for (const tier of tiers) {
      for (const section of tier.sections) {
        if (!isSectionBuilt(section, layout)) continue
        drawn += sectionSeatMatrices(section.placement, tierAt(tier, section.placement), spec.field, layout).length / MATRIX_SIZE
      }
    }
    expect(drawn).toBe(computeCapacity(spec))
  })

  it('every corner ramp, in every tier, meets the sides next to it', () => {
    let ramps = 0
    for (const tier of tiers) {
      for (const corner of ['ne', 'nw', 'sw', 'se'] as Corner[]) {
        const placement = { kind: 'corner', corner } as const
        const own = tierAt(tier, placement)
        if (!own.transition) continue
        ramps++
        const path = tierSectionPlan(placement, own, layout, spec.field).path
        for (const [side, end] of [
          [CORNER_SIDES[corner][0], own.transition.from],
          [CORNER_SIDES[corner][1], own.transition.to],
        ] as const) {
          const sidePlacement = { kind: 'side', side } as const
          for (const [canonical, real] of [
            [own.setback, end.setback],
            [tierBackEdge(own), tierBackEdge(end)],
          ]) {
            expect(endGap(placement, path(canonical), sidePlacement, sectionPlan(sidePlacement, layout, spec.field).path(real))).toBeLessThan(0.01)
          }
        }
      }
    }
    // The corners next to the flat side, in all three tiers.
    expect(ramps).toBe(6)
  })

  it('the wall ends on the lines where the flat side meets its corners', () => {
    const wall = placementBoxWall(tiers, EAST, layout)!
    for (const corner of ['ne', 'se'] as const) {
      const placement = { kind: 'corner', corner } as const
      for (const d of [wall.from, wall.to]) {
        expect(endGap(EAST, sectionPlan(EAST, layout, spec.field).path(d), placement, sectionPlan(placement, layout, spec.field).path(d))).toBeLessThan(0.01)
      }
    }
  })

  it('the roof of the flat side starts on top of the wall', () => {
    const wall = placementBoxWall(tiers, EAST, layout)!
    const span = stadiumRoofSpans(tiers, spec.roof, layout).find((s) => placementKey(s.placement) === 'east')!.span
    expect(span.dBack).toBeCloseTo(wall.to, 9)
    expect(span.standTop).toBeCloseTo(wall.top, 9)
  })

  it('nothing outside the norms: no block and no warning', () => {
    expect(checkFeasibility(spec).filter((result) => result.level !== 'info')).toEqual([])
  })
})
