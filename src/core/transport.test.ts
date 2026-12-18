import { describe, expect, it } from 'vitest'
import { checkFeasibility } from './feasibility'
import { fenceLine } from './perimeter'
import { stadiumExtents } from './site'
import { lotEdges } from './siteCut'
import { SIDEWALK_WIDTH } from './siteLimits'
import { CURB_WIDTH } from './siteStreets'
import { stadiumSpecSchema } from './spec'
import { buildSurroundingElements, ROAD_WIDTH } from './surroundingElements'
import { createLargeStadiumSpec } from './testStadiums'
import { cityBusPlace, METRO, SHELTER, STOP_BANDS, STOP_MARK, transport, transportBoxes } from './transport'

const ON = { fence: true, turnstiles: true, transport: true }

function withLot(streets: ('north' | 'south' | 'east' | 'west')[]) {
  const base = createLargeStadiumSpec()
  const ext = stadiumExtents(base)
  const site = { length: ext.north + ext.south + 80, width: ext.east + ext.west + 80, offsetX: 0, offsetZ: 0, streets }
  return { ...base, site, operation: ON }
}

describe('public transport (phase 33, step 5)', () => {
  it('puts the bus stop on the sidewalk of the west street, its bands inside it', () => {
    const spec = withLot(['west', 'north'])
    const t = transport(spec)!
    const e = lotEdges(spec.site)
    const stop = t.stop!
    expect(stop.toRoad).toEqual([0, -1])
    // Shelter and boarding (2.4 m, WRI) fill the sidewalk past the curb strip, never the road.
    const half = (STOP_BANDS.shelter + STOP_BANDS.boarding) / 2
    expect(-stop.z - half).toBeCloseTo(e.west + CURB_WIDTH, 9)
    expect(-stop.z + half).toBeLessThanOrEqual(e.west + SIDEWALK_WIDTH + 1e-9)
    expect(t.stopMissing).toBeNull()
  })

  it('falls back to the other streets in order, and to the west road of the surroundings', () => {
    expect(transport(withLot(['east', 'north']))!.stop!.toRoad).toEqual([1, 0])
    const spec = { ...createLargeStadiumSpec(), surroundings: { environment: 'city' as const, elements: ['plaza' as const, 'streets' as const] }, operation: ON }
    const stop = transport(spec)!.stop!
    const road = buildSurroundingElements(spec).roads.find((r) => r.x1 - r.x0 < r.z1 - r.z0 && r.z1 < 0)!
    expect(stop.x - (STOP_BANDS.shelter + STOP_BANDS.boarding) / 2).toBeCloseTo(ROAD_WIDTH / 2, 9)
    // Along the road, before the plaza, and the shelter between two of its trees (every 16 m from 10 m past its far end).
    expect(stop.z + SHELTER.length / 2).toBeLessThan(road.z1)
    const fromTree = (((stop.z - road.z0 - 10) % 16) + 16) % 16
    expect(fromTree).toBeCloseTo(8, 9)
  })

  it('has no bus stop without a street, and says so', () => {
    const spec = { ...createLargeStadiumSpec(), operation: ON }
    const t = transport(spec)!
    expect(t.stop).toBeNull()
    expect(t.stopMissing).toBe('street')
    expect(checkFeasibility(spec).find((r) => r.id === 'operation-transport')?.message).toMatch(/Não há ponto de ônibus/)
  })

  it('puts the metro entrance outside the fence and past the west street', () => {
    for (const spec of [withLot(['west']), { ...createLargeStadiumSpec(), operation: ON }]) {
      const metro = transport(spec)!.metro
      const depth = METRO.opening + 2 * METRO.wall
      const nearest = -metro.z - depth / 2
      expect(nearest).toBeGreaterThan(-Math.min(...[metro.x - METRO.length / 2, metro.x + METRO.length / 2].map((x) => fenceZ(spec, x))))
      if (spec.site) expect(nearest).toBeGreaterThan(lotEdges(spec.site).west + 20)
    }
  })

  it('draws it all, and keeps the choice in the file', () => {
    const spec = withLot(['west'])
    const boxes = transportBoxes(transport(spec))
    expect(cityBusPlace(transport(spec))).not.toBeNull()
    expect(boxes.marks.length / 16).toBe(4)
    expect(boxes.sign.length / 16).toBe(1)
    expect(boxes.marks[0]).toBeCloseTo(STOP_MARK.length, 9)
    expect(transportBoxes(null).dark.length).toBe(0)
    expect(stadiumSpecSchema.parse(spec).operation?.transport).toBe(true)
    expect(transport({ ...spec, operation: { fence: true, turnstiles: false } })).toBeNull()
  })
})

/** The outermost z (toward -z) where the fence line crosses x = const. */
function fenceZ(spec: Parameters<typeof fenceLine>[0], x: number): number {
  const line = fenceLine(spec)
  let z = 0
  for (let i = 0; i < line.length; i++) {
    const [ax, az] = line[i]
    const [bx, bz] = line[(i + 1) % line.length]
    if ((ax - x) * (bx - x) > 0 || ax === bx) continue
    z = Math.min(z, az + ((x - ax) / (bx - ax)) * (bz - az))
  }
  return z
}
