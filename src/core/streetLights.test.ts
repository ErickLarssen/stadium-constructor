import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { buildCity } from './city'
import { entrances } from './entrances'
import { perimeter } from './perimeter'
import { type StadiumSpec, stadiumSpecSchema } from './spec'
import { LAMP_KINDS, lampMatrices, POOL_RADIUS_PER_HEIGHT, POOL_Y, streetLights, streetLightsOn } from './streetLights'
import { buildSurroundingElements } from './surroundingElements'
import { createLargeStadiumSpec } from './testStadiums'

type Element = 'plaza' | 'parking' | 'streets' | 'trees'
const withSurroundings = (environment: 'city' | 'park', elements: Element[], extra: Partial<StadiumSpec> = {}): StadiumSpec => ({
  ...createLargeStadiumSpec(),
  surroundings: { environment, elements },
  ...extra,
})
const ALL_OPERATION = { fence: true, turnstiles: true, teamBuses: true, tvAndVip: true, entrances: true, furniture: true }
const CITY = withSurroundings('city', ['plaza', 'parking', 'streets', 'trees'], { operation: ALL_OPERATION })
const lampsOf = (spec: StadiumSpec) => streetLights(spec, computeCapacity(spec))

describe('street lights (phase 39)', () => {
  it('sizes from REFERENCIAS §4: road poles 8 to 10 m, 2.5 to 3 heights apart; pedestrian poles up to 4.5 m', () => {
    for (const kind of ['road', 'avenue'] as const) {
      const { height, spacing } = LAMP_KINDS[kind]
      expect(height).toBeGreaterThanOrEqual(8)
      expect(height).toBeLessThanOrEqual(10)
      expect(spacing / height).toBeGreaterThanOrEqual(2.5)
      expect(spacing / height).toBeLessThanOrEqual(3)
    }
    expect(LAMP_KINDS.walk.height).toBeLessThanOrEqual(4.5)
  })

  it('every street and road of the city gets poles, never more than one spacing of the avenue apart', () => {
    const lamps = lampsOf(CITY)
    const city = buildCity(CITY)!
    const around = buildSurroundingElements(CITY)
    for (const r of [...city.roads, ...around.roads]) {
      const alongX = r.x1 - r.x0 >= r.z1 - r.z0
      if ((alongX ? r.x1 - r.x0 : r.z1 - r.z0) < 40) continue
      const s = lamps
        .filter((l) => (alongX ? l.x > r.x0 && l.x < r.x1 && l.z > r.z0 - 3 && l.z < r.z1 + 3 : l.z > r.z0 && l.z < r.z1 && l.x > r.x0 - 3 && l.x < r.x1 + 3))
        .map((l) => (alongX ? l.x : l.z))
        .sort((a, b) => a - b)
      const ends = [alongX ? r.x0 : r.z0, ...s, alongX ? r.x1 : r.z1]
      for (let i = 1; i < ends.length; i++) expect(ends[i] - ends[i - 1]).toBeLessThanOrEqual(LAMP_KINDS.avenue.spacing)
    }
  })

  it('no pole on a road, in a lot, next to a tree, or too close to another pole', () => {
    const lamps = lampsOf(CITY)
    const city = buildCity(CITY)!
    const around = buildSurroundingElements(CITY)
    const inside = (r: { x0: number; x1: number; z0: number; z1: number }, x: number, z: number) => x > r.x0 && x < r.x1 && z > r.z0 && z < r.z1
    for (const l of lamps) {
      expect([...city.roads, ...around.roads, ...around.lots].some((r) => inside(r, l.x, l.z))).toBe(false)
      expect([...city.trees, ...city.minorTrees, ...around.trees].some((t) => Math.hypot(t.x - l.x, t.z - l.z) < 1.5)).toBe(false)
    }
    for (let i = 0; i < lamps.length; i++)
      for (let j = i + 1; j < lamps.length; j++) expect(Math.hypot(lamps[i].x - lamps[j].x, lamps[i].z - lamps[j].z)).toBeGreaterThanOrEqual(4)
    // About a million distances: more than the 5 s default when the whole suite runs at once.
  }, 30000)

  it('keeps the bus bay, the TV compound, the turnstiles and the entrance walkways free', () => {
    const lamps = lampsOf(CITY)
    const p = perimeter(CITY, computeCapacity(CITY))
    for (const l of lamps) {
      if (p.team && 'buses' in p.team) {
        const inBay = l.x > p.team.x1 && l.x < p.team.x2 && l.z > Math.min(p.team.bayZ, p.team.wallZ) && l.z < Math.max(p.team.bayZ, p.team.wallZ)
        expect(inBay).toBe(false)
      }
      if (p.tv && 'trucks' in p.tv) {
        const inTv = l.x > p.tv.x1 && l.x < p.tv.x2 && l.z > Math.min(p.tv.outZ, p.tv.wallZ) && l.z < Math.max(p.tv.outZ, p.tv.wallZ)
        expect(inTv).toBe(false)
      }
      for (const b of p.banks) expect(Math.hypot(b.x - l.x, b.z - l.z)).toBeGreaterThan(b.width / 2)
    }
    // The walkways have their own poles (phase 36): none of these right on their axis, between bank and gate.
    const list = entrances(CITY, computeCapacity(CITY))
    expect(list.portals.length).toBeGreaterThan(0)
    for (const portal of list.portals) {
      const bank = p.banks[portal.bank]
      const [ux, uz] = [Math.cos(bank.angle), Math.sin(bank.angle)]
      const start = Math.hypot(bank.x, bank.z)
      for (const l of lamps) {
        const along = l.x * ux + l.z * uz
        const across = Math.abs(-l.x * uz + l.z * ux)
        expect(along > start && along < start + 10 && across < bank.width / 2).toBe(false)
      }
    }
  })

  it('around the stadium: in the plaza when there is one, along the fence line when not', () => {
    const plaza = buildSurroundingElements(CITY).plaza!
    const reserved = buildSurroundingElements(CITY).reserved
    const walk = lampsOf(CITY).filter((l) => l.kind === 'walk')
    const inPlaza = walk.filter((l) => Math.abs(l.x) < plaza.halfLength && Math.abs(l.z) < plaza.halfWidth && (Math.abs(l.x) > reserved.halfLength || Math.abs(l.z) > reserved.halfWidth))
    expect(inPlaza.length).toBeGreaterThan(20)
    // No surroundings at all: a ring of pedestrian poles around the stadium.
    const bare = lampsOf(createLargeStadiumSpec())
    expect(bare.length).toBeGreaterThan(20)
    expect(bare.every((l) => l.kind === 'walk')).toBe(true)
  })

  it('the squares of the city get pedestrian poles beside their paths', () => {
    const city = buildCity(CITY)!
    expect(city.squares.length).toBeGreaterThan(0)
    const walk = lampsOf(CITY).filter((l) => l.kind === 'walk')
    for (const sq of city.squares) expect(walk.some((l) => l.x > sq.x0 && l.x < sq.x1 && l.z > sq.z0 && l.z < sq.z1)).toBe(true)
  })

  it('the head points over what the pole lights, and the same stadium always gives the same poles', () => {
    const lamps = lampsOf(CITY)
    expect(lampsOf(CITY)).toEqual(lamps)
    const around = buildSurroundingElements(CITY)
    // A pole beside a road of the surroundings leans over it.
    for (const r of around.roads) {
      const alongX = r.x1 - r.x0 >= r.z1 - r.z0
      for (const l of lamps.filter((m) => m.kind === 'avenue' && (alongX ? m.x > r.x0 + 6 && m.x < r.x1 - 6 && Math.min(Math.abs(m.z - r.z0), Math.abs(m.z - r.z1)) < 1 : m.z > r.z0 + 6 && m.z < r.z1 - 6 && Math.min(Math.abs(m.x - r.x0), Math.abs(m.x - r.x1)) < 1))) {
        const [cx, cz] = [(r.x0 + r.x1) / 2, (r.z0 + r.z1) / 2]
        const toward = alongX ? Math.sign(cz - l.z) * Math.sin(l.angle) : Math.sign(cx - l.x) * Math.cos(l.angle)
        expect(toward).toBeGreaterThan(0.9)
      }
    }
  })
})

describe('street light pieces (phase 39, step 2)', () => {
  const lamp = { x: 10, z: -4, angle: Math.PI / 2, kind: 'road' as const }
  const m = lampMatrices([lamp, { x: 0, z: 0, angle: 0, kind: 'walk' }])
  const at = (a: Float32Array, k: number) => [a[k * 16 + 12], a[k * 16 + 13], a[k * 16 + 14]]

  it('one of each piece per pole; the pole stands on the ground, as tall as its kind', () => {
    for (const a of [m.poles, m.arms, m.heads, m.pools]) expect(a.length).toBe(2 * 16)
    expect(at(m.poles, 0)).toEqual([10, LAMP_KINDS.road.height / 2, -4])
    // Its height (the length of the y column).
    expect(m.poles[5]).toBe(LAMP_KINDS.road.height)
  })

  it('the head hangs at the end of the arm, over what it lights, below the top; the pool lies under it', () => {
    const [hx, hy, hz] = at(m.heads, 0)
    expect(hx).toBeCloseTo(10)
    expect(hz).toBeCloseTo(-4 + LAMP_KINDS.road.arm)
    expect(hy).toBeLessThan(LAMP_KINDS.road.height)
    expect(hy).toBeGreaterThan(LAMP_KINDS.road.height - 0.5)
    const [px, py, pz] = at(m.pools, 0)
    expect(px).toBeCloseTo(hx)
    expect(pz).toBeCloseTo(hz)
    expect(py).toBeCloseTo(POOL_Y)
    expect(m.pools[0]).toBeCloseTo(2 * LAMP_KINDS.road.height * POOL_RADIUS_PER_HEIGHT)
  })

  it('a pedestrian pole gets a smaller pool than a road pole', () => {
    expect(m.pools[16]).toBeLessThan(m.pools[0])
  })
})

describe('street lights on or off (phase 39, step 3)', () => {
  it('on by default; lighting.streetLights false takes them all out', () => {
    const spec = createLargeStadiumSpec()
    expect(streetLightsOn(spec)).toBe(true)
    const off: StadiumSpec = { ...spec, lighting: { ...spec.lighting, streetLights: false } }
    expect(streetLightsOn(off)).toBe(false)
    expect(lampsOf(off)).toEqual([])
    // A saved or shared stadium keeps the choice; "true" is never written (on is the default).
    expect(stadiumSpecSchema.safeParse(off).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, lighting: { streetLights: true } }).success).toBe(false)
  })
})
