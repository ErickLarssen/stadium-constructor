import { describe, expect, it } from 'vitest'
import { computeFieldLines, type StripLine } from './fieldLines'
import {
  CENTER_CIRCLE_RADIUS,
  FIELD_LENGTH,
  FIELD_WIDTH,
  LINE_WIDTH,
  PENALTY_AREA_DEPTH,
  PENALTY_AREA_WIDTH,
} from './constants'

const field = { length: FIELD_LENGTH, width: FIELD_WIDTH }
const lines = computeFieldLines(field)
const strips = lines.filter((l): l is StripLine => l.kind === 'strip')

describe('computeFieldLines', () => {
  it('draws the touchlines along the full length, at the field edges', () => {
    const touchlines = strips.filter((s) => s.sizeX === FIELD_LENGTH)
    expect(touchlines).toHaveLength(2)
    expect(touchlines.map((s) => s.z).sort((a, b) => a - b)).toEqual([-FIELD_WIDTH / 2, FIELD_WIDTH / 2])
    for (const s of touchlines) {
      expect(s.x).toBe(0)
      expect(s.sizeZ).toBe(LINE_WIDTH)
    }
  })

  it('draws the goal lines and the halfway line across the full width', () => {
    const across = strips.filter((s) => s.sizeZ === FIELD_WIDTH)
    expect(across.map((s) => s.x).sort((a, b) => a - b)).toEqual([-FIELD_LENGTH / 2, 0, FIELD_LENGTH / 2])
  })

  it('draws a center circle with the official radius', () => {
    const ring = lines.find((l) => l.kind === 'ring')
    expect(ring).toBeDefined()
    if (ring?.kind !== 'ring') return
    expect((ring.innerRadius + ring.outerRadius) / 2).toBeCloseTo(CENTER_CIRCLE_RADIUS)
    expect(ring.outerRadius - ring.innerRadius).toBeCloseTo(LINE_WIDTH)
  })

  it('puts the penalty area front edges 16.5 m inside each goal line, symmetrically', () => {
    const fronts = strips.filter((s) => s.sizeZ === PENALTY_AREA_WIDTH)
    const xs = fronts.map((s) => s.x).sort((a, b) => a - b)
    expect(xs).toHaveLength(2)
    expect(xs[0]).toBeCloseTo(-FIELD_LENGTH / 2 + PENALTY_AREA_DEPTH)
    expect(xs[1]).toBeCloseTo(FIELD_LENGTH / 2 - PENALTY_AREA_DEPTH)
  })

  it('keeps every line inside the field outline', () => {
    const margin = LINE_WIDTH / 2 + 1e-9
    for (const s of strips) {
      expect(Math.abs(s.x) + s.sizeX / 2).toBeLessThanOrEqual(FIELD_LENGTH / 2 + margin)
      expect(Math.abs(s.z) + s.sizeZ / 2).toBeLessThanOrEqual(FIELD_WIDTH / 2 + margin)
    }
  })

  it('follows a custom field size', () => {
    const small = computeFieldLines({ length: 90, width: 60 })
    const smallTouchlines = small.filter((l) => l.kind === 'strip' && l.sizeX === 90)
    expect(smallTouchlines).toHaveLength(2)
  })
})
