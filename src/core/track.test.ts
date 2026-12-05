import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { hasTrack, ovalKeepOut, ovalOffset, minOvalEndSpace, runoffKeepOut } from './ovalLayout'
import { MATRIX_SIZE, seatPosition, sectionSeatMatrices } from './seatLayout'
import { resolvePlanLayout } from './sectionPlan'
import { ALL_PLACEMENTS } from './roofGeometry'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers } from './tierLayout'
import {
  buildTrackParts,
  TRACK_INNER_RADIUS,
  TRACK_OUTER_RADIUS,
  TRACK_STANDS_MARGIN,
  TRACK_STRAIGHT,
  trackLoop,
} from './track'

function ovalWithTrack(enabled = true): StadiumSpec {
  const spec = createDefaultSpec()
  spec.layout = { ...spec.layout, shape: 'oval', track: { ...spec.layout.track, enabled } }
  spec.tiers[0].sections = spec.tiers[0].sections.map((s) => ({ ...s, enabled: true }))
  return spec
}

/** Distance of a point from the track's center line (the segment between the two bend centers). */
function trackDistance(x: number, z: number): number {
  const half = TRACK_STRAIGHT / 2
  const clampedX = Math.max(-half, Math.min(half, x))
  return Math.hypot(x - clampedX, z)
}

describe('athletics track', () => {
  it('is a standard 400 m track: lane 1 measures about 400 m (30 cm from the inside edge)', () => {
    const r = TRACK_INNER_RADIUS + 0.3
    expect(2 * TRACK_STRAIGHT + 2 * Math.PI * r).toBeCloseTo(400, 0)
  })

  it('the field and its corners fit inside the track', () => {
    const field = createDefaultSpec().field
    expect(trackDistance(field.length / 2, field.width / 2)).toBeLessThan(TRACK_INNER_RADIUS)
  })

  it('every loop has the same number of points (so the rings join)', () => {
    expect(trackLoop(10).length).toBe(trackLoop(40).length)
  })

  it('builds a flat surface, lane lines and infield, all facing up, as wide as the track', () => {
    const parts = buildTrackParts()
    for (const part of [parts.surface, parts.lines, parts.infield]) {
      expect(part.positions.length).toBeGreaterThan(0)
      expect(allTrianglesFaceTheirNormals(part)).toBe(true)
    }
    const { min, max } = meshBounds(parts.surface)
    expect(max[0]).toBeCloseTo(TRACK_STRAIGHT / 2 + TRACK_OUTER_RADIUS, 1)
    expect(min[2]).toBeCloseTo(-TRACK_OUTER_RADIUS, 1)
  })

  it('is only drawn in an oval stadium with the track on', () => {
    expect(hasTrack(ovalWithTrack())).toBe(true)
    expect(hasTrack(ovalWithTrack(false))).toBe(false)
    const rounded = ovalWithTrack()
    rounded.layout.shape = 'rounded'
    expect(hasTrack(rounded)).toBe(false)
  })
})

describe('oval with track', () => {
  it('the end space grows by itself to fit the bends', () => {
    const spec = ovalWithTrack()
    const min = minOvalEndSpace(spec.field, 8, ovalKeepOut(spec))
    expect(min).toBeGreaterThan(minOvalEndSpace(spec.field, 8, [runoffKeepOut(spec.field)]))
    expect(ovalOffset(spec.field, 8, 0, ovalKeepOut(spec)).x).toBe(min)
  })

  it('no seat is on the track (every first-row seat is outside it, with the margin)', () => {
    const spec = ovalWithTrack()
    const layout = resolvePlanLayout(spec)
    const tier = resolveTiers(spec.tiers)[0]
    for (const placement of ALL_PLACEMENTS) {
      const matrices = sectionSeatMatrices(placement, tier, spec.field, layout)
      const t = sectionTransform(placement, spec.field)
      for (let i = 0; i < matrices.length / MATRIX_SIZE; i += 5) {
        const [x, , z] = applyTransform(t, seatPosition(matrices, i))
        expect(trackDistance(x, z)).toBeGreaterThan(TRACK_OUTER_RADIUS + TRACK_STANDS_MARGIN - 0.5)
      }
    }
  })
})
