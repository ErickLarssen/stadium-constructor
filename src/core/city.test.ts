import { describe, expect, it } from 'vitest'
import { AVENUE_SIDEWALK, buildCity, CITY_BLOCK, CITY_PITCH, CITY_STREET, cityCore } from './city'
import { LANDSCAPE_INNER } from './landscape'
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
