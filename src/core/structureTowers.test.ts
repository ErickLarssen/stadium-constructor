import { describe, expect, it } from 'vitest'
import { exitAnchors, TOWER_GAP, towerFootprint } from './exitStairs'
import { RAMP_INNER_RADIUS, rampCenter } from './exitRamps'
import { buildFloodlights, HEAD_ON_TOWER, HEAD_HEIGHT, towerFeet } from './floodlights'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { buildStructureTowers, stadiumTop, structureTowers, TOWER_OVER_STADIUM, TOWER_RADIUS, towersBlocker } from './structureTowers'
import { createLargeStadiumSpec } from './testStadiums'

function withTowers(style: 'concrete' | 'lattice' = 'concrete', shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.roof = { ...spec.roof, coverage: 'full' }
  spec.towers = { style }
  return spec
}

describe('spec', () => {
  it('accepts both styles, refuses others; old stadiums still valid', () => {
    expect(stadiumSpecSchema.safeParse(withTowers('concrete')).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withTowers('lattice')).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withTowers(), towers: { style: 'wood' } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(createLargeStadiumSpec()).success).toBe(true)
    expect(structureTowers(createLargeStadiumSpec())).toEqual([])
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}`, () => {
    const spec = withTowers('concrete', shape)
    const towers = structureTowers(spec)
    const anchors = exitAnchors(spec, 0)

    it('one tower outside each corner, centered on the helical ramp, inside its empty middle', () => {
      expect(towers.length).toBe(4)
      expect(new Set(towers.map((t) => `${Math.sign(t.x)}${Math.sign(t.z)}`)).size).toBe(4)
      towers.forEach((tower, i) => {
        const [cx, cz] = rampCenter(anchors[i])
        expect(tower.x).toBeCloseTo(cx)
        expect(tower.z).toBeCloseTo(cz)
        // Outside the stand: farther from the center than the outer point of the corner.
        expect(Math.hypot(tower.x, tower.z) - TOWER_RADIUS).toBeGreaterThan(Math.hypot(anchors[i].x, anchors[i].z))
      })
      expect(TOWER_RADIUS).toBeLessThan(RAMP_INNER_RADIUS)
    })

    it('does not touch the stair towers (they stand between the stand and it)', () => {
      const stairsEnd = TOWER_GAP + towerFootprint().depth
      for (const [i, tower] of towers.entries()) {
        const along = (tower.x - anchors[i].x) * anchors[i].ux + (tower.z - anchors[i].z) * anchors[i].uz
        expect(along - TOWER_RADIUS).toBeGreaterThan(stairsEnd)
      }
    })

    it('taller than the stadium; beams from its top to the roof', () => {
      for (const tower of towers) {
        expect(tower.height).toBeCloseTo(stadiumTop(spec) + TOWER_OVER_STADIUM)
        expect(tower.beams.length).toBeGreaterThanOrEqual(2)
        for (const [start, end] of tower.beams) {
          // Starts at the side of the tower, near its top; ends lower, closer to the field.
          expect(Math.hypot(start[0] - tower.x, start[2] - tower.z)).toBeCloseTo(TOWER_RADIUS)
          expect(start[1]).toBeGreaterThan(tower.height - 1)
          expect(end[1]).toBeLessThan(start[1])
          expect(Math.hypot(end[0], end[2])).toBeLessThan(Math.hypot(tower.x, tower.z))
        }
      }
    })
  })
}

describe('needs a roof', () => {
  it('no roof: blocked, nothing drawn', () => {
    const spec = { ...withTowers(), roof: { ...createLargeStadiumSpec().roof, coverage: 'none' as const, sectionCoverage: undefined } }
    expect(towersBlocker(spec)).toBe('roof')
    expect(structureTowers(spec)).toEqual([])
    expect(buildStructureTowers(spec).bars.length).toBe(0)
    expect(towersBlocker(withTowers())).toBeNull()
  })
})

describe('pieces', () => {
  it('concrete: one cylinder per tower plus beams; lattice: bars only', () => {
    const concrete = buildStructureTowers(withTowers('concrete'))
    expect(concrete.cylinders.length / 16).toBe(4)
    const lattice = buildStructureTowers(withTowers('lattice'))
    expect(lattice.cylinders.length).toBe(0)
    expect(lattice.bars.length / 16).toBeGreaterThan(concrete.bars.length / 16 + 4 * 4)
    // Every piece stays within the height of the towers.
    const height = lattice.towers[0].height
    for (let i = 0; i < lattice.bars.length; i += 16) expect(lattice.bars[i + 13]).toBeLessThanOrEqual(height + 0.01)
  })

  it('the default stadium (no roof) has no towers', () => {
    expect(structureTowers({ ...createDefaultSpec(), towers: { style: 'concrete' } })).toEqual([])
  })
})

describe('floodlight towers', () => {
  it('with structural towers, the heads sit on top of them (no masts of their own)', () => {
    // Floodlight towers need the four corners open (a roof is fine then).
    const spec: StadiumSpec = { ...withTowers('concrete', 'rectangular'), lighting: { floodlights: 'towers' } }
    const towers = structureTowers(spec)
    const lights = buildFloodlights(spec)
    expect(lights.sources.length).toBe(4)
    lights.sources.forEach((source, i) => {
      expect(source.head[0]).toBeCloseTo(towers[i].x)
      expect(source.head[2]).toBeCloseTo(towers[i].z)
      expect(source.head[1]).toBeCloseTo(towers[i].height + HEAD_ON_TOWER + HEAD_HEIGHT / 2)
    })
    // Without them, the masts stand where they always did.
    const { towers: _none, ...noTowers } = spec
    const plain = buildFloodlights(noTowers)
    plain.sources.forEach((source, i) => expect(source.head[0]).toBeCloseTo(towerFeet(noTowers)[i][0]))
  })
})
