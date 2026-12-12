import { describe, expect, it } from 'vitest'
import { checkRoofShape } from './feasibility'
import { ROOF_CLEARANCE } from './roofGeometry'
import { alongLine, limitRoofMove, LONGEST_BUILT, lockedSpan, MAX_EDGE_SLOPE, roofEdgeLines, roofExtremes, roofHandles, roofMeasure } from './roofLimits'
import { defaultRoofPoints, moveRoofPoint, ROOF_POINT_RANGES, type RoofPointKind } from './roofShape'
import type { Roof, RoofPoints, StadiumShape, StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

const SHAPES: StadiumShape[] = ['rounded', 'square', 'rectangular', 'oval']
const STRUCTURES: Roof['structure'][] = [undefined, 'truss', 'masts']

function roofed(shape: StadiumShape = 'rounded', structure?: Roof['structure'], points?: RoofPoints): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.roof = { ...spec.roof, coverage: 'full', ...(structure && { structure }), ...(points && { points }) }
  return spec
}
const free = (): RoofPoints => ({ inner: defaultRoofPoints().inner, outer: defaultRoofPoints().outer, height: defaultRoofPoints().height })

describe('limits of the roof points', () => {
  it('each structure warns at its longest real roof and locks 25% beyond it', () => {
    expect([lockedSpan(undefined), lockedSpan('truss'), lockedSpan('masts')]).toEqual([67.5, 91.25, 72.5])
  })

  it('without a roof there is nothing to measure', () => {
    const spec = roofed()
    expect(roofMeasure({ ...spec, roof: { ...spec.roof, coverage: 'none' } })).toBeNull()
  })

  // A fixed sequence of "random" numbers, so a failure can be repeated.
  let seed = 7
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647

  for (const shape of SHAPES) {
    for (const structure of STRUCTURES) {
      it(`${shape}, ${structure ?? 'none'}: after any drags the roof is still a possible one`, () => {
        const measure = roofMeasure(roofed(shape, structure))!
        let points = free()
        for (let k = 0; k < 40; k++) {
          const kind: RoofPointKind = (['inner', 'height', 'inner', 'outer'] as const)[k % 4]
          const index = Math.floor(random() * 12)
          const { min, max } = ROOF_POINT_RANGES[kind]
          const { value } = limitRoofMove(measure, points, kind, index, min - 20 + random() * (max - min + 40))
          points = moveRoofPoint(points, kind, index, value)
        }
        const { span, slope } = roofExtremes(measure, points)
        expect(span).toBeLessThanOrEqual(lockedSpan(structure) + 1e-3)
        expect(slope).toBeLessThanOrEqual(MAX_EDGE_SLOPE + 1e-3)
        // The clearance over the last row holds along the whole edge.
        const lines = roofEdgeLines(measure, points)
        measure.pieces.forEach((piece, i) => {
          for (const p of [...lines[i * 2], ...lines[i * 2 + 1]]) expect(p[1]).toBeGreaterThanOrEqual(piece.span.standTop + ROOF_CLEARANCE - 1e-6)
        })
        expect(checkRoofShape(roofed(shape, structure, points)).filter((r) => r.level === 'block')).toEqual([])
      })
    }
  }

  it('says which limit stopped the point', () => {
    const plain = { ...defaultRoofPoints() }
    const weak = roofMeasure(roofed())!
    const far = limitRoofMove(weak, plain, 'inner', 3, 60)
    expect(far.reason).toBe('span')
    // One step (0.5 m) short of the limit, at most.
    expect(roofExtremes(weak, moveRoofPoint(plain, 'inner', 3, far.value)).span).toBeGreaterThan(lockedSpan(undefined) - 0.6)
    expect(limitRoofMove(roofMeasure(roofed('rounded', 'truss'))!, plain, 'inner', 3, 60).value).toBeGreaterThan(far.value)
    expect(limitRoofMove(weak, plain, 'height', 3, 30).reason).toBe('steep')
    expect(limitRoofMove(weak, plain, 'height', 3, -5)).toEqual({ value: 0, reason: 'clearance' })
    expect(limitRoofMove(weak, plain, 'outer', 3, 50)).toEqual({ value: 30, reason: 'range' })
    expect(limitRoofMove(weak, plain, 'inner', 3, 4.2)).toEqual({ value: 4, reason: null })
  })

  it('a roof already beyond the limit can come back, not go farther', () => {
    const far = moveRoofPoint(defaultRoofPoints(), 'inner', 3, 30)
    const measure = roofMeasure(roofed('rounded', undefined, far))!
    expect(limitRoofMove(measure, far, 'inner', 3, 35)).toEqual({ value: 30, reason: 'already' })
    expect(limitRoofMove(measure, far, 'inner', 3, 20)).toEqual({ value: 20, reason: null })
  })
})

describe('the roof in the feasibility report', () => {
  const reach = (span: number, structure?: Roof['structure']) => {
    const plain = roofExtremes(roofMeasure(roofed())!, defaultRoofPoints()).span
    return checkRoofShape(roofed('rounded', structure, moveRoofPoint(defaultRoofPoints(), 'inner', 3, span - plain)))
  }
  it('warns "never built" beyond the longest real one and blocks beyond the lock', () => {
    expect(reach(LONGEST_BUILT.truss, 'truss')).toEqual([])
    expect(reach(LONGEST_BUILT.truss + 2, 'truss')).toMatchObject([{ id: 'roof-span', level: 'warning', norm: false }])
    expect(reach(lockedSpan(undefined) + 2)).toMatchObject([{ id: 'roof-span', level: 'block' }])
  })
  it('warns about an edge that climbs too much', () => {
    const steep = { ...free(), height: [0, 0, 0, 30, 0, 0, 0, 0, 0, 0, 0, 0] }
    expect(checkRoofShape(roofed('rounded', 'truss', steep))).toMatchObject([{ id: 'roof-slope', level: 'warning' }])
  })
})

describe('the handles', () => {
  it('a handle moves by its direction for each meter of its value', () => {
    for (const shape of SHAPES) {
      const measure = roofMeasure(roofed(shape, 'truss'))!
      const before = roofHandles(measure, free())
      expect(before).toHaveLength(36)
      for (const handle of before) {
        if (handle.kind === 'height') continue
        const after = roofHandles(measure, moveRoofPoint(free(), handle.kind, handle.index, 4)).find((h) => h.kind === handle.kind && h.index === handle.index)!
        after.at.forEach((v, axis) => expect(v).toBeCloseTo(handle.at[axis] + 4 * handle.direction[axis], 6))
      }
    }
  })

  it('finds the place on a line nearest to the pointer', () => {
    // Looking down at the x axis from above x = 5.
    expect(alongLine([0, 0, 0], [1, 0, 0], [5, 10, 3], [0, -1, 0])).toBeCloseTo(5, 9)
    expect(alongLine([0, 0, 0], [0, 1, 0], [5, 10, 0], [0, -1, 0])).toBeNull()
  })
})
