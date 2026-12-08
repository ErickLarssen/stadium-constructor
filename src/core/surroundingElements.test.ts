import { describe, expect, it } from 'vitest'
import { stadiumBounds } from './cameraFraming'
import { towerFeet } from './floodlights'
import { LANDSCAPE_INNER } from './landscape'
import { createDefaultSpec, type StadiumSpec, stadiumSpecSchema } from './spec'
import {
  buildSurroundingElements,
  CAR_SHARE,
  DEFAULT_ELEMENTS,
  PLAZA_WIDTH,
  type Rect,
  reservedBox,
  ROAD_WIDTH,
  type SurroundingElement,
} from './surroundingElements'
import { createLargeStadiumSpec } from './testStadiums'

const ALL: SurroundingElement[] = ['plaza', 'parking', 'streets', 'trees']
const withElements = (spec: StadiumSpec, elements: SurroundingElement[]): StadiumSpec => ({ ...spec, surroundings: { environment: 'city', elements } })
const inside = (x: number, z: number, r: Rect, margin = 0) => x > r.x0 - margin && x < r.x1 + margin && z > r.z0 - margin && z < r.z1 + margin
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 && b.x0 < a.x1 && a.z0 < b.z1 && b.z0 < a.z1

describe('elements around the stadium', () => {
  it('nothing without surroundings or without elements', () => {
    const none = buildSurroundingElements(createDefaultSpec())
    expect([none.plaza, ...none.roads, ...none.lots, ...none.cars, ...none.trunks]).toEqual([null])
    const empty = buildSurroundingElements(withElements(createDefaultSpec(), []))
    expect(empty.plaza).toBeNull()
    expect(empty.roads.length + empty.lots.length + empty.trunks.length).toBe(0)
  })

  for (const [name, make] of [
    ['default', createDefaultSpec],
    ['large', createLargeStadiumSpec],
  ] as const) {
    it(`${name} stadium: the reserved box holds the stadium and its towers; everything else is out of it and before the landscape`, () => {
      const spec = withElements(make(), ALL)
      const box = reservedBox(spec)
      const bounds = stadiumBounds(spec)
      expect(box.halfLength).toBeGreaterThan(bounds.halfLength)
      expect(box.halfWidth).toBeGreaterThan(bounds.halfWidth)
      for (const [x, z] of towerFeet(spec)) expect(Math.abs(x) < box.halfLength && Math.abs(z) < box.halfWidth).toBe(true)
      const layout = buildSurroundingElements(spec)
      const reserved: Rect = { x0: -box.halfLength, x1: box.halfLength, z0: -box.halfWidth, z1: box.halfWidth }
      expect(layout.plaza).toEqual({ halfLength: box.halfLength + PLAZA_WIDTH, halfWidth: box.halfWidth + PLAZA_WIDTH, corner: 30 })
      expect(layout.roads).toHaveLength(4)
      expect(layout.lots).toHaveLength(4)
      for (const lot of layout.lots) {
        expect(overlap(lot, reserved)).toBe(false)
        for (const road of layout.roads) expect(overlap(lot, road)).toBe(false)
        expect(Math.max(Math.abs(lot.x0), Math.abs(lot.x1))).toBeLessThan(LANDSCAPE_INNER)
      }
      for (const road of layout.roads) {
        expect(Math.max(Math.abs(road.x0), Math.abs(road.x1), Math.abs(road.z0), Math.abs(road.z1))).toBeLessThanOrEqual(LANDSCAPE_INNER)
        expect(Math.min(road.x1 - road.x0, road.z1 - road.z0)).toBe(ROAD_WIDTH)
      }
      for (const tree of layout.trunks) {
        expect(inside(tree.x, tree.z, reserved)).toBe(false)
        for (const road of layout.roads) expect(inside(tree.x, tree.z, road, 1)).toBe(false)
        for (const lot of layout.lots) expect(inside(tree.x, tree.z, lot)).toBe(false)
      }
      for (const car of layout.cars) expect(layout.lots.some((lot) => inside(car.x, car.z, lot))).toBe(true)
    })
  }

  it('cars in about CAR_SHARE of the stalls, the same every time', () => {
    const spec = withElements(createDefaultSpec(), ['parking'])
    const layout = buildSurroundingElements(spec)
    // Each double row: stalls + 1 dividers across both rows, and one line between the rows.
    const rows = layout.stallLines.filter((l) => l.across < 1).length
    const dividers = layout.stallLines.filter((l) => l.across > 1).length
    const stalls = 2 * (dividers - rows)
    expect(layout.cars.length / stalls).toBeGreaterThan(CAR_SHARE - 0.1)
    expect(layout.cars.length / stalls).toBeLessThan(CAR_SHARE + 0.1)
    expect(buildSurroundingElements(spec)).toEqual(layout)
  })

  it('without the plaza the roads come up to the reserved box; trees without streets only around the plaza', () => {
    const spec = createDefaultSpec()
    const box = reservedBox(spec)
    const roads = buildSurroundingElements(withElements(spec, ['streets'])).roads
    expect(Math.min(...roads.filter((r) => r.x0 > 0).map((r) => r.x0))).toBeCloseTo(box.halfLength)
    const alone = buildSurroundingElements(withElements(spec, ['trees']))
    expect(alone.trunks.length).toBeGreaterThan(10)
    for (const t of alone.trunks) expect(Math.abs(t.x) < box.halfLength + PLAZA_WIDTH && Math.abs(t.z) < box.halfWidth + PLAZA_WIDTH).toBe(true)
  })

  it('each environment comes with its own elements; the schema refuses repeats', () => {
    expect(DEFAULT_ELEMENTS.city).toEqual(ALL)
    for (const list of Object.values(DEFAULT_ELEMENTS)) expect(list.length).toBeGreaterThan(0)
    const spec = createDefaultSpec()
    expect(stadiumSpecSchema.safeParse({ ...spec, surroundings: { environment: 'city', elements: ALL } }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, surroundings: { environment: 'city', elements: ['trees', 'trees'] } }).success).toBe(false)
  })
})
