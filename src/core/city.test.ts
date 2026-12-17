import { describe, expect, it } from 'vitest'
import { AVENUE_SIDEWALK, buildCity, cityOutskirts, insideRing, OUTSKIRTS_EDGE, OUTSKIRTS_THIN, BUILDING_TYPES, CITY_BLOCK, CITY_LOT, CITY_PITCH, CITY_STREET, type CityLot, cityCore, cityRise, FLOOR_HEIGHT, NEAR_SQUARE, SQUARE_PATH, SQUARE_SHARE, STREET_TREE } from './city'
import { buildLandscape, CITY_OUTSKIRTS, LANDSCAPE_INNER } from './landscape'
import { fenceLine } from './perimeter'
import { stadiumExtents } from './site'
import type { StadiumSpec } from './spec'
import { buildSurroundingElements, type Rect, ROAD_WIDTH } from './surroundingElements'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { transport } from './transport'

const ALL = { fence: true, turnstiles: true, teamBuses: true, tvAndVip: true, transport: true }
const EPS = 1e-6
const overlap = (a: Rect, b: Rect) => a.x0 < b.x1 - EPS && b.x0 < a.x1 - EPS && a.z0 < b.z1 - EPS && b.z0 < a.z1 - EPS

function settings(base: StadiumSpec): [string, StadiumSpec][] {
  const ext = stadiumExtents(base)
  const city = (elements: ('plaza' | 'parking' | 'streets' | 'trees')[]) => ({ environment: 'city' as const, elements })
  return [
    ['cidade completa', { ...base, surroundings: city(['plaza', 'parking', 'streets', 'trees']) }],
    ['sem nada em volta', { ...base, surroundings: city([]) }],
    ['com operação', { ...base, surroundings: city(['plaza', 'streets', 'trees']), operation: ALL }],
    ['com lote', { ...base, surroundings: city(['trees']), operation: ALL, site: { length: ext.north + ext.south + 120, width: ext.east + ext.west + 120, offsetX: 0, offsetZ: 0, streets: ['west', 'north'] } }],
  ]
}

describe('the city around the stadium (phase 34, step 1)', () => {
  it('is only in the city environment', () => {
    const spec = createFromTemplate(STADIUM_TEMPLATES[0].id)
    expect(buildCity({ ...spec, surroundings: undefined })).toBeNull()
    expect(buildCity({ ...spec, surroundings: { environment: 'park', elements: ['trees'] } })).toBeNull()
  })

  for (const template of STADIUM_TEMPLATES) {
    for (const [label, spec] of settings(createFromTemplate(template.id))) {
      it(`${template.id}, ${label}: blocks and streets fit, apart from each other and from the stadium`, () => {
        const city = buildCity(spec)!
        expect(city.blocks.length).toBeGreaterThan(20)
        const problems: string[] = []
        // The core holds everything around the stadium.
        const around = buildSurroundingElements(spec)
        const inCore = (x: number, z: number) => x >= city.core.x0 && x <= city.core.x1 && z >= city.core.z0 && z <= city.core.z1
        if (around.plaza && !inCore(around.plaza.halfLength, around.plaza.halfWidth)) problems.push('praça fora do núcleo')
        for (const lot of around.lots) if (!inCore(lot.x0, lot.z0) || !inCore(lot.x1, lot.z1)) problems.push('estacionamento fora do núcleo')
        if (spec.operation) {
          if (!fenceLine(spec).every(([x, z]) => inCore(x, z))) problems.push('grade fora do núcleo')
          const t = transport(spec)!
          if (!inCore(t.metro.x, t.metro.z) || (t.stop && !inCore(t.stop.x, t.stop.z))) problems.push('transporte fora do núcleo')
        }
        city.blocks.forEach((b, i) => {
          if (overlap(b, city.core)) problems.push(`quadra ${i} no núcleo`)
          for (const [x, z] of [[b.x0, b.z0], [b.x1, b.z0], [b.x0, b.z1], [b.x1, b.z1]]) if (Math.hypot(x, z) > LANDSCAPE_INNER + EPS) problems.push(`quadra ${i} na paisagem`)
          city.blocks.slice(i + 1).forEach((o, j) => overlap(b, o) && problems.push(`quadras ${i} e ${i + 1 + j}`))
          city.roads.forEach((r, j) => overlap(b, r) && problems.push(`quadra ${i} e rua ${j}`))
          around.roads.forEach((r, j) => overlap(b, r) && problems.push(`quadra ${i} e avenida ${j}`))
        })
        city.roads.forEach((r, i) => city.roads.slice(i + 1).forEach((o, j) => overlap(r, o) && problems.push(`ruas ${i} e ${i + 1 + j}`)))
        expect(problems).toEqual([])
      })
    }
  }

  it('makes 92 m blocks with 2 m sidewalks and 8 m roads, and wider sidewalks on the avenues', () => {
    const spec = { ...createFromTemplate(STADIUM_TEMPLATES[0].id), surroundings: { environment: 'city' as const, elements: [] } }
    const city = buildCity(spec)!
    const inner = city.blocks.find((b) => b.walk.x0 === CITY_STREET.sidewalk && b.walk.x1 === CITY_STREET.sidewalk && b.walk.z0 === CITY_STREET.sidewalk && b.walk.z1 === CITY_STREET.sidewalk)!
    expect(inner.x1 - inner.x0).toBeCloseTo(CITY_BLOCK, 9)
    expect(CITY_PITCH - CITY_BLOCK).toBe(CITY_STREET.road)
    // A block on the avenue (x = 0): the road is ROAD_WIDTH and its sidewalk wider.
    const onAvenue = city.blocks.find((b) => Math.abs(b.x0 - ROAD_WIDTH / 2) < EPS)!
    expect(onAvenue.walk.x0).toBe(AVENUE_SIDEWALK)
    // Without the surroundings streets the city draws the avenues itself, with their crossings.
    expect(city.roads.some((r) => r.z0 < 0 && r.z1 > 0 && r.z1 - r.z0 === ROAD_WIDTH)).toBe(true)
    expect(city.marks.length).toBeGreaterThan(100)
  })

  it('leaves out the avenues the surroundings already draw', () => {
    const spec = { ...createFromTemplate(STADIUM_TEMPLATES[0].id), surroundings: { environment: 'city' as const, elements: ['streets' as const] } }
    const city = buildCity(spec)!
    expect(city.roads.some((r) => (r.z0 === -ROAD_WIDTH / 2 && r.z1 === ROAD_WIDTH / 2) || (r.x0 === -ROAD_WIDTH / 2 && r.x1 === ROAD_WIDTH / 2))).toBe(false)
    expect(cityCore(spec).x1).toBeGreaterThan(0)
  })
})

describe('the buildings of the city (phase 34, step 2)', () => {
  const spec = { ...createFromTemplate(STADIUM_TEMPLATES[0].id), surroundings: { environment: 'city' as const, elements: ['plaza' as const, 'parking' as const, 'streets' as const, 'trees' as const] } }
  const city = buildCity(spec)!

  it('splits each block into lots of at least 5 m of front and 125 m², inside its sidewalks, apart from each other', () => {
    const problems: string[] = []
    for (const b of city.blocks) {
      if (city.squares.some((s) => s.cell[0] === b.cell[0] && s.cell[1] === b.cell[1])) continue
      const inner = { x0: b.x0 + b.walk.x0, x1: b.x1 - b.walk.x1, z0: b.z0 + b.walk.z0, z1: b.z1 - b.walk.z1 }
      const lots = city.lots.filter((l) => l.x0 >= b.x0 - EPS && l.x1 <= b.x1 + EPS && l.z0 >= b.z0 - EPS && l.z1 <= b.z1 + EPS)
      expect(lots.length).toBeGreaterThan(8)
      lots.forEach((l, i) => {
        if (l.x0 < inner.x0 - EPS || l.x1 > inner.x1 + EPS || l.z0 < inner.z0 - EPS || l.z1 > inner.z1 + EPS) problems.push('lote na calçada')
        const front = l.front[0] === 0 ? l.x1 - l.x0 : l.z1 - l.z0
        if (front < CITY_LOT.minFront || (l.x1 - l.x0) * (l.z1 - l.z0) < CITY_LOT.minArea) problems.push(`lote pequeno ${front}`)
        lots.slice(i + 1).forEach((o) => overlap(l, o) && problems.push('lotes sobrepostos'))
      })
    }
    expect(problems).toEqual([])
  })

  it('keeps every building and roof piece inside its lot, the right height, set back from the street', () => {
    const problems: string[] = []
    for (const l of city.lots) {
      for (const p of [...l.bodies, ...l.roofs]) {
        if (p.x - p.width / 2 < l.x0 - EPS || p.x + p.width / 2 > l.x1 + EPS || p.z - p.depth / 2 < l.z0 - EPS || p.z + p.depth / 2 > l.z1 + EPS) problems.push('fora do lote')
        if (p.width <= 0 || p.depth <= 0 || p.height <= 0) problems.push('peça vazia')
      }
      const top = Math.max(...l.bodies.map((p) => p.y + p.height))
      const floors = Math.round(top / FLOOR_HEIGHT)
      if (Math.abs(top - floors * FLOOR_HEIGHT) > EPS || floors < 1 || floors > BUILDING_TYPES.tower.floors[1]) problems.push(`altura ${top}`)
      // Roof pieces stand on the top of the building.
      for (const r of l.roofs) if (Math.abs(r.y - top) > EPS) problems.push('topo solto')
      // The building never touches the front edge unless it is a row building (setback 0).
      const body = l.bodies[0]
      const gap = l.front[1] > 0 ? l.z1 - (body.z + body.depth / 2) : l.front[1] < 0 ? body.z - body.depth / 2 - l.z0 : l.front[0] > 0 ? l.x1 - (body.x + body.width / 2) : body.x - body.width / 2 - l.x0
      if (![BUILDING_TYPES.house.setback, BUILDING_TYPES.row.setback, BUILDING_TYPES.tower.setback].some((s) => Math.abs(gap - s) < EPS)) problems.push(`recuo ${gap}`)
    }
    expect(problems).toEqual([])
  })

  it('is low beside the stadium and taller far away, toward downtown, and the same every time', () => {
    const height = (l: CityLot) => Math.max(...l.bodies.map((p) => p.y + p.height))
    const near = city.lots.filter((l) => Math.hypot((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2) < 300)
    const far = city.lots.filter((l) => Math.hypot((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2) > 450)
    const mean = (ls: CityLot[]) => ls.reduce((s, l) => s + height(l), 0) / ls.length
    expect(mean(far)).toBeGreaterThan(mean(near) * 1.5)
    // Beside the stadium (cityRise under TOWER_RISE): no towers, at most 5 floors.
    expect(Math.max(...near.map(height))).toBeLessThanOrEqual(5 * FLOOR_HEIGHT)
    expect(cityRise(-300, -220)).toBeGreaterThan(cityRise(300, 220))
    expect(buildCity(spec)!.lots).toEqual(city.lots)
    // Editing the stadium does not shuffle the blocks that stay.
    const other = buildCity({ ...spec, surroundings: { ...spec.surroundings, elements: ['plaza' as const, 'streets' as const, 'trees' as const] } })!
    const same = other.lots.filter((l) => city.lots.some((o) => o.x0 === l.x0 && o.z0 === l.z0))
    expect(same.length).toBeGreaterThan(0)
    for (const l of same) expect(l).toEqual(city.lots.find((o) => o.x0 === l.x0 && o.z0 === l.z0))
  })
})

describe('the squares and trees of the city (phase 34, step 3)', () => {
  const full = { environment: 'city' as const, elements: ['plaza' as const, 'parking' as const, 'streets' as const, 'trees' as const] }
  const specs = STADIUM_TEMPLATES.flatMap((t) => settings(createFromTemplate(t.id)).map(([label, spec]) => [`${t.id}, ${label}`, spec] as const))
  const within = (x: number, z: number, r: Rect) => x > r.x0 + EPS && x < r.x1 - EPS && z > r.z0 + EPS && z < r.z1 - EPS

  it('makes about one block in eight a square, never two side by side, always one near the stadium, without lots', () => {
    let blocks = 0
    let squares = 0
    for (const [label, spec] of specs) {
      const city = buildCity(spec)!
      blocks += city.blocks.length
      squares += city.squares.length
      for (const [i, a] of city.squares.entries()) {
        for (const b of city.squares.slice(i + 1)) expect(Math.max(Math.abs(a.cell[0] - b.cell[0]), Math.abs(a.cell[1] - b.cell[1])), label).toBeGreaterThan(1)
      }
      expect(city.squares.some((s) => Math.hypot((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2) <= NEAR_SQUARE), label).toBe(true)
      for (const sq of city.squares) {
        expect(city.lots.some((l) => within((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, sq)), label).toBe(false)
        for (const p of [...sq.paths, ...sq.benches]) expect(within(p.x, p.z, sq), label).toBe(true)
      }
    }
    expect(squares / blocks).toBeGreaterThan(SQUARE_SHARE / 3)
    expect(squares / blocks).toBeLessThan(SQUARE_SHARE * 2)
  })

  it('puts no tree on a road, a building, a path, outside the city or too close to a corner or to each other', () => {
    for (const [label, spec] of specs) {
      const city = buildCity(spec)!
      const all = [...city.trees, ...city.minorTrees]
      const problems: string[] = []
      // Every tree is on a block (so off the roads and out of the stadium's core).
      let placed = 0
      for (const b of city.blocks) {
        const inner = { x0: b.x0 + b.walk.x0, x1: b.x1 - b.walk.x1, z0: b.z0 + b.walk.z0, z1: b.z1 - b.walk.z1 }
        const trees = all.filter((t) => within(t.x, t.z, b))
        placed += trees.length
        const bodies = city.lots.filter((l) => within((l.x0 + l.x1) / 2, (l.z0 + l.z1) / 2, b)).flatMap((l) => l.bodies)
        const sq = city.squares.find((s) => s.cell[0] === b.cell[0] && s.cell[1] === b.cell[1])
        for (const t of trees) {
          if (within(t.x, t.z, city.core)) problems.push('no estádio')
          if (bodies.some((p) => within(t.x, t.z, { x0: p.x - p.width / 2, x1: p.x + p.width / 2, z0: p.z - p.depth / 2, z1: p.z + p.depth / 2 }))) problems.push('no prédio')
          if (sq && within(t.x, t.z, sq) && (Math.abs(t.x - (sq.x0 + sq.x1) / 2) < SQUARE_PATH.width / 2 || Math.abs(t.z - (sq.z0 + sq.z1) / 2) < SQUARE_PATH.width / 2)) problems.push('no caminho')
        }
        // Along each sidewalk: small trees on the 2 m sidewalks, large ones on the avenues; the gaps and the corners.
        const onWalk = trees.filter((t) => !within(t.x, t.z, inner))
        for (const t of onWalk) {
          const walk = t.z < inner.z0 ? b.walk.z0 : t.z > inner.z1 ? b.walk.z1 : t.x < inner.x0 ? b.walk.x0 : b.walk.x1
          const large = walk > STREET_TREE.largeSidewalk
          if (t.species !== (large ? 'broad' : 'slender')) problems.push(`espécie ${t.species} em calçada de ${walk}`)
          const corner = Math.min(...[inner.x0, inner.x1].flatMap((x) => [inner.z0, inner.z1].map((z) => Math.hypot(t.x - x, t.z - z))))
          if (corner < STREET_TREE.corner - EPS) problems.push(`esquina ${corner}`)
          const minGap = large ? STREET_TREE.large.minGap : STREET_TREE.small.minGap
          for (const o of onWalk) if (o !== t && Math.hypot(o.x - t.x, o.z - t.z) < minGap - EPS) problems.push('árvores juntas')
        }
      }
      expect(placed, label).toBe(all.length)
      expect(problems.slice(0, 5), label).toEqual([])
      expect(all.length, label).toBeGreaterThan(city.blocks.length * 10)
      // The small street trees and the yard trees are the ones the low quality leaves out.
      expect(city.trees.some((t) => t.species === 'slender')).toBe(false)
      expect(city.minorTrees.every((t) => t.species === 'slender' || t.species === 'broad')).toBe(true)
    }
  })

  it('leaves the avenue sidewalks to the surroundings trees when they are on, and is the same every time', () => {
    const spec = { ...createFromTemplate(STADIUM_TEMPLATES[0].id), surroundings: full }
    const city = buildCity(spec)!
    const onAvenue = (c: NonNullable<ReturnType<typeof buildCity>>) =>
      [...c.trees, ...c.minorTrees].filter((t) => c.blocks.some((b) => within(t.x, t.z, b) && (b.walk.x0 === AVENUE_SIDEWALK || b.walk.x1 === AVENUE_SIDEWALK || b.walk.z0 === AVENUE_SIDEWALK || b.walk.z1 === AVENUE_SIDEWALK) && (Math.abs(t.x) < ROAD_WIDTH / 2 + AVENUE_SIDEWALK || Math.abs(t.z) < ROAD_WIDTH / 2 + AVENUE_SIDEWALK)))
    expect(onAvenue(city)).toEqual([])
    const bare = buildCity({ ...spec, surroundings: { environment: 'city', elements: [] } })!
    expect(onAvenue(bare).length).toBeGreaterThan(10)
    expect(onAvenue(bare).every((t) => t.species === 'broad')).toBe(true)
    expect(buildCity(spec)).toEqual(city)
  })
})

describe('the outskirts of the city (phase 34, step 4)', () => {
  const outskirts = cityOutskirts()
  const slabRect = (p: { x: number; z: number; width: number; depth: number }): Rect => ({ x0: p.x - p.width / 2, x1: p.x + p.width / 2, z0: p.z - p.depth / 2, z1: p.z + p.depth / 2 })

  it('fills the grid past the city, out to CITY_OUTSKIRTS, never where the city is, thinning out toward the edge', () => {
    const spec = { ...createFromTemplate(STADIUM_TEMPLATES[0].id), surroundings: { environment: 'city' as const, elements: [] } }
    const city = buildCity(spec)!
    const slabs = outskirts.slabs.map(slabRect)
    for (const s of slabs) {
      expect(insideRing(s)).toBe(false)
      expect(Math.hypot((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)).toBeLessThanOrEqual(CITY_OUTSKIRTS)
      for (const b of city.blocks) expect(overlap(s, b)).toBe(false)
      for (const r of city.roads) expect(overlap(s, r)).toBe(false)
    }
    // Every building stands on a slab.
    for (const p of outskirts.bodies) expect(slabs.some((s) => p.x > s.x0 && p.x < s.x1 && p.z > s.z0 && p.z < s.z1)).toBe(true)
    // Up to OUTSKIRTS_THIN every block is there; near the edge, about OUTSKIRTS_EDGE of them.
    const share = (r0: number, r1: number) => {
      let all = 0
      for (let i = -15; i < 15; i++) {
        for (let j = -15; j < 15; j++) {
          const r = Math.hypot((i + 0.5) * CITY_PITCH, (j + 0.5) * CITY_PITCH)
          if (r > r0 && r <= r1 && !insideRing({ x0: i * CITY_PITCH + 4, x1: (i + 1) * CITY_PITCH - 4, z0: j * CITY_PITCH + 4, z1: (j + 1) * CITY_PITCH - 4 })) all++
        }
      }
      const kept = slabs.filter((s) => {
        const r = Math.hypot((s.x0 + s.x1) / 2, (s.z0 + s.z1) / 2)
        return r > r0 && r <= r1
      }).length
      return kept / all
    }
    expect(share(LANDSCAPE_INNER, OUTSKIRTS_THIN)).toBeGreaterThan(0.97)
    expect(share(CITY_OUTSKIRTS - 150, CITY_OUTSKIRTS)).toBeLessThan(0.6)
    expect(share(CITY_OUTSKIRTS - 150, CITY_OUTSKIRTS)).toBeGreaterThan(OUTSKIRTS_EDGE / 2)
  })

  it('is the same every time, has fewer blocks in the low quality, and the landscape of the city starts past it', () => {
    expect(cityOutskirts()).toEqual(outskirts)
    expect(cityOutskirts(0.4).slabs.length).toBeLessThan(outskirts.slabs.length * 0.55)
    const landscape = buildLandscape('city')
    for (const p of landscape.buildings) expect(Math.hypot(p.x, p.z) - Math.max(p.width, p.depth) * 0.75).toBeGreaterThanOrEqual(CITY_OUTSKIRTS)
    for (const p of landscape.trunks) expect(Math.hypot(p.x, p.z)).toBeGreaterThan(CITY_OUTSKIRTS - 80)
  })
})
