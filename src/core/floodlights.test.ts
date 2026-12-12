import { describe, expect, it } from 'vitest'
import { roofLook } from './catalog/roofs'
import { exitAnchors } from './exitAnchors'
import { stadiumBounds } from './cameraFraming'
import { insideOutline } from './stadiumFloor'
import {
  buildFloodlights,
  floodlightBlocker,
  ROOF_LAMP_SPACING,
  ROOF_MAX_SPREAD,
  HEAD_HEIGHT,
  LAMP_COLUMNS,
  LAMP_ROWS,
  MAST_RISE,
  mastFeet,
  SPREAD_MARGIN,
  stadiumTop,
  floodlightTowersBlocker,
  BAR_LIFT,
  BAR_SHARE,
  BAR_SOURCES,
  lightBarPath,
  lightBarsBlocker,
} from './floodlights'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { roofTopHeight, roofUnderside, stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { resolveTiers } from './tierLayout'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

/**
 * A stadium where towers are allowed: the oval with no roof, the rectangular shape, and the other
 * shapes with both ends "open" (all four corners open).
 */
function withTowers(shape: StadiumShape = 'rectangular'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  const ends = shape === 'rounded' || shape === 'square' ? { north: 'open' as const, south: 'open' as const } : spec.layout.ends
  spec.layout = { ...spec.layout, shape, ends }
  if (shape === 'oval') spec.roof = { ...spec.roof, coverage: 'none' }
  spec.lighting = { floodlights: 'towers' }
  return spec
}

describe('where towers are allowed', () => {
  const with_ = (shape: StadiumShape, coverage: 'none' | 'partial', ends?: 'open') => {
    const spec = createLargeStadiumSpec()
    spec.layout = { ...spec.layout, shape, ends: ends ? { north: ends, south: ends } : undefined }
    spec.roof = { ...spec.roof, coverage }
    delete spec.roof.sectionCoverage
    return spec
  }

  it('four open corners (rectangular, or both ends open), with or without a roof', () => {
    for (const coverage of ['none', 'partial'] as const) {
      expect(floodlightTowersBlocker(with_('rectangular', coverage))).toBeNull()
      expect(floodlightTowersBlocker(with_('rounded', coverage, 'open'))).toBeNull()
      expect(floodlightTowersBlocker(with_('square', coverage, 'open'))).toBeNull()
    }
  })

  it('an oval only without a roof; closed corners never', () => {
    expect(floodlightTowersBlocker(with_('oval', 'none'))).toBeNull()
    expect(floodlightTowersBlocker(with_('oval', 'partial'))).toBe('roof')
    for (const coverage of ['none', 'partial'] as const) {
      expect(floodlightTowersBlocker(with_('rounded', coverage))).toBe('shape')
      expect(floodlightTowersBlocker(with_('square', coverage))).toBe('shape')
    }
    // One end open is not enough: the other two corners are closed.
    const half = with_('square', 'none')
    half.layout = { ...half.layout, ends: { north: 'open', south: 'same' } }
    expect(floodlightTowersBlocker(half)).toBe('shape')
  })

  it('where they are not allowed (an old link), nothing is drawn', () => {
    const spec = { ...with_('rounded', 'partial'), lighting: { floodlights: 'towers' as const } }
    const lights = buildFloodlights(spec)
    expect(lights.sources).toEqual([])
    expect(lights.steel.length).toBe(0)
    expect(lights.overhead).toBeNull()
  })
})

describe('spec', () => {
  it('accepts towers, refuses unknown styles', () => {
    expect(stadiumSpecSchema.safeParse(withTowers()).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withTowers(), lighting: { floodlights: 'lasers' } }).success).toBe(false)
  })

  it('none without the lighting block', () => {
    expect(buildFloodlights(createLargeStadiumSpec()).sources).toEqual([])
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}: masts on the structure`, () => {
    const spec = withTowers(shape)
    const lights = buildFloodlights(spec)
    const feet = mastFeet(spec)
    const tiers = resolveTiers(spec.tiers)

    it('four masts, one per quarter, standing on top of the stands (never on the ground outside)', () => {
      expect(lights.sources).toHaveLength(4)
      expect(feet).toHaveLength(4)
      const bounds = stadiumBounds(spec)
      const quarters = new Set(feet.map((f) => `${Math.sign(f.x)},${Math.sign(f.z)}`))
      expect(quarters.size).toBe(4)
      const top = Math.max(...tiers.map((t) => t.baseHeight))
      for (const foot of feet) {
        // Inside the outline of the stadium, past the field and its runoff.
        expect(Math.abs(foot.x)).toBeLessThan(bounds.halfLength)
        expect(Math.abs(foot.z)).toBeLessThan(bounds.halfWidth)
        expect(Math.abs(foot.x) > spec.field.length / 2 + spec.field.runoff || Math.abs(foot.z) > spec.field.width / 2 + spec.field.runoff).toBe(true)
        // Up on the stand, not on the ground.
        expect(foot.y).toBeGreaterThan(top)
      }
    })

    it('a mast MAST_RISE tall, its head on top, lamps facing the field', () => {
      lights.sources.forEach((tower, i) => {
        expect(tower.head[1]).toBeCloseTo(feet[i].y + MAST_RISE + HEAD_HEIGHT / 2)
        const toCenter = [-tower.head[0], -tower.head[1], -tower.head[2]]
        const length = Math.hypot(...toCenter)
        const dot = tower.aim.reduce((sum, v, k) => sum + v * toCenter[k], 0) / length
        expect(dot).toBeCloseTo(1)
      })
      expect(lights.lamps.length / 16).toBe(4 * LAMP_ROWS * LAMP_COLUMNS)
      expect(lights.glows.length / 3).toBe(4 * LAMP_ROWS * LAMP_COLUMNS)
      expect(lights.steel.length / 16).toBe(8)
      for (let i = 0; i < lights.glows.length / 3; i++) {
        const tower = lights.sources[Math.floor(i / (LAMP_ROWS * LAMP_COLUMNS))]
        const offset = [0, 1, 2].map((k) => lights.glows[i * 3 + k] - tower.head[k])
        expect(offset.reduce((sum, v, k) => sum + v * tower.aim[k], 0)).toBeGreaterThan(0)
      }
    })
  })
}

describe('masts and the roof', () => {
  it('rectangular with a roof on the sides: the mast stands on the roof, not through it', () => {
    const spec = withTowers('rectangular')
    spec.roof = { ...spec.roof, coverage: 'full' }
    const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec))
    expect(spans.length).toBeGreaterThan(0)
    const roofTop = Math.max(...spans.map((s) => roofTopHeight(s.span, roofLook(spec.roof))))
    for (const foot of mastFeet(spec)) expect(foot.y).toBeCloseTo(roofTop)
  })

  it('without stands: no masts', () => {
    const base = createDefaultSpec()
    const spec = { ...base, layout: { ...base.layout, shape: 'rectangular' as const }, tiers: [], lighting: { floodlights: 'towers' as const } }
    expect(mastFeet(spec)).toEqual([])
    expect(buildFloodlights(spec).sources).toEqual([])
  })

  it('the old towers of a saved stadium or link now open as masts on the structure', () => {
    const spec = withTowers('rectangular')
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(buildFloodlights(spec).sources.every((s) => insideOutline([[-500, -500], [500, -500], [500, 500], [-500, 500]], s.head[0], s.head[2]))).toBe(true)
  })
})

describe('cone of light', () => {
  it('a mast reaches the corners of the field and the stands of the other quarters, and not far beyond', () => {
    const spec = withTowers()
    const lights = buildFloodlights(spec)
    expect(lights.sources).toHaveLength(4)
    const anchors = exitAnchors(spec, 0)
    for (const tower of lights.sources) {
      const others = anchors.filter((a) => !(Math.sign(a.x) === Math.sign(tower.head[0]) && Math.sign(a.z) === Math.sign(tower.head[2])))
      const points = [
        ...[1, -1].flatMap((sx) => [1, -1].map((sz) => [(sx * spec.field.length) / 2, 0, (sz * spec.field.width) / 2])),
        ...others.map((a) => [a.x, 0, a.z]),
      ]
      for (const p of points) {
        const v = [p[0] - tower.head[0], p[1] - tower.head[1], p[2] - tower.head[2]]
        const angle = Math.acos(v.reduce((sum, x, i) => sum + x * tower.aim[i], 0) / Math.hypot(...v))
        expect(angle).toBeLessThanOrEqual(tower.spread - SPREAD_MARGIN + 1e-9)
      }
      // Wide (it is close to the stands at the other end of its side), but under the largest cone.
      expect(tower.spread).toBeLessThan(Math.PI / 2.2)
    }
  })
})

describe('on the roof', () => {
  function withRoof(kind: 'roof-edge' | 'ring', shape: StadiumShape = 'rounded'): StadiumSpec {
    const spec = createLargeStadiumSpec()
    spec.layout = { ...spec.layout, shape }
    spec.roof = { ...spec.roof, coverage: 'partial' }
    delete spec.roof.sectionCoverage
    spec.lighting = { floodlights: kind }
    return spec
  }

  it('need a roof somewhere', () => {
    const spec = withRoof('roof-edge')
    expect(floodlightBlocker(spec)).toBeNull()
    const open = { ...spec, roof: { ...spec.roof, coverage: 'none' as const } }
    expect(floodlightBlocker(open)).toBe('roof')
    expect(buildFloodlights(open).lamps.length).toBe(0)
    expect(buildFloodlights({ ...open, lighting: { floodlights: 'ring' } }).strip.positions.length).toBe(0)
  })

  for (const shape of ['rounded', 'rectangular'] as StadiumShape[]) {
    it(`${shape}: roof-edge fixtures on top of the front edge of the roof, about ROOF_LAMP_SPACING apart, facing the field`, () => {
      const spec = withRoof('roof-edge', shape)
      const lights = buildFloodlights(spec)
      const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec))
      const fixtures = lights.steel.length / 16
      expect(fixtures).toBeGreaterThan(40)
      expect(lights.lamps.length / 16).toBe(fixtures * 2)
      const roofTop = Math.max(...spans.map(({ span }) => roofTopHeight(span, roofLook(spec.roof))))
      for (let i = 0; i < lights.steel.length; i += 16) {
        // Above the roof surface, not floating far above it.
        expect(lights.steel[i + 13]).toBeGreaterThan(0)
        expect(lights.steel[i + 13]).toBeLessThan(roofTop + 2)
      }
      // Spaced about ROOF_LAMP_SPACING apart.
      const at = (i: number) => [lights.steel[i * 16 + 12], lights.steel[i * 16 + 14]]
      for (let i = 0; i < fixtures; i++) {
        let nearest = Infinity
        for (let j = 0; j < fixtures; j++) if (j !== i) nearest = Math.min(nearest, Math.hypot(at(i)[0] - at(j)[0], at(i)[1] - at(j)[1]))
        expect(nearest).toBeGreaterThan(ROOF_LAMP_SPACING * 0.5)
        expect(nearest).toBeLessThan(ROOF_LAMP_SPACING * 1.5)
      }
      // One cone of light per side, aimed at the center, wide enough for the field.
      expect(lights.sources).toHaveLength(4)
      for (const source of lights.sources) {
        const toCenter = source.head.map((v) => -v)
        const dot = source.aim.reduce((sum, v, i) => sum + v * toCenter[i], 0) / Math.hypot(...toCenter)
        expect(dot).toBeCloseTo(1)
        expect(source.spread).toBeLessThanOrEqual(ROOF_MAX_SPREAD + 1e-9)
      }
    })
  }

  it('the light ring: a strip just under the front edge of the roof, facing down, all around', () => {
    const spec = withRoof('ring')
    const lights = buildFloodlights(spec)
    expect(lights.lamps.length).toBe(0)
    expect(lights.strip.positions.length).toBeGreaterThan(0)
    expect(allTrianglesFaceTheirNormals(lights.strip)).toBe(true)
    // Facing down (under the roof) or flat toward the field (the lip on the front of the edge).
    for (let i = 1; i < lights.strip.normals.length; i += 3) expect([-1, 0]).toContain(lights.strip.normals[i])
    expect(lights.strip.normals.filter((_, i) => i % 3 === 1 && lights.strip.normals[i] === 0).length).toBeGreaterThan(0)
    // Every corner of the strip is under the roof (below its top) and above the stands.
    const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, resolvePlanLayout(spec))
    const lowestFront = Math.min(...spans.map(({ span }) => roofUnderside(span, roofLook(spec.roof))[0][1]))
    for (let i = 1; i < lights.strip.positions.length; i += 3) expect(lights.strip.positions[i]).toBeGreaterThan(lowestFront - 2)
    // It goes all around: points in every quarter.
    const quarters = new Set<string>()
    for (let i = 0; i < lights.strip.positions.length; i += 3) quarters.add(`${Math.sign(lights.strip.positions[i])}${Math.sign(lights.strip.positions[i + 2])}`)
    expect(quarters.size).toBe(4)
  })
})

describe('single cone from above (lower graphics quality)', () => {
  it('above the stadium, looking down, reaching the field and the stands', () => {
    for (const kind of ['towers', 'roof-edge'] as const) {
      const spec = withTowers()
      spec.roof = { ...spec.roof, coverage: 'partial' }
      spec.lighting = { floodlights: kind }
      const { overhead } = buildFloodlights(spec)
      expect(overhead).not.toBeNull()
      expect(overhead!.head[1]).toBeGreaterThan(stadiumTop(spec))
      expect(overhead!.aim).toEqual([0, -1, 0])
      expect(overhead!.spread).toBeLessThan(Math.PI / 2)
      const anchors = exitAnchors(spec, 0)
      for (const a of anchors) {
        const angle = Math.atan2(Math.hypot(a.x, a.z), overhead!.head[1])
        expect(angle).toBeLessThan(overhead!.spread)
      }
    }
    expect(buildFloodlights(createLargeStadiumSpec()).overhead).toBeNull()
  })
})

describe('light bars over the west and east stands', () => {
  function withBars(shape: StadiumShape = 'oval', coverage: 'none' | 'partial' = 'none'): StadiumSpec {
    const spec = createLargeStadiumSpec()
    spec.layout = { ...spec.layout, shape }
    spec.roof = { ...spec.roof, coverage }
    delete spec.roof.sectionCoverage
    spec.lighting = { floodlights: 'bars' }
    return spec
  }

  it('only on an oval with no roof; old links elsewhere draw nothing', () => {
    expect(stadiumSpecSchema.safeParse(withBars()).success).toBe(true)
    expect(lightBarsBlocker(withBars())).toBeNull()
    expect(lightBarsBlocker(withBars('oval', 'partial'))).toBe('roof')
    for (const shape of ['rounded', 'square', 'rectangular'] as StadiumShape[]) {
      expect(lightBarsBlocker(withBars(shape))).toBe('shape')
      const lights = buildFloodlights(withBars(shape))
      expect(lights.sources).toEqual([])
      expect(lights.lamps.length).toBe(0)
    }
  })

  it('two bars, BAR_LIFT above the top of the stand, along most of the side, two cones each', () => {
    const spec = withBars()
    const top = stadiumTop(spec)
    for (const side of ['west', 'east'] as const) {
      const points = lightBarPath(spec, side)!
      expect(points.length).toBeGreaterThan(3)
      for (const p of points) {
        expect(p[1]).toBeCloseTo(top + BAR_LIFT)
        // West is -z, east is +z.
        expect(Math.sign(p[2])).toBe(side === 'west' ? -1 : 1)
      }
      // Along x it reaches past most of the field.
      const xs = points.map((p) => p[0])
      expect(Math.max(...xs) - Math.min(...xs)).toBeGreaterThan(spec.field.length * 0.8)
      expect(Math.max(...xs) + Math.min(...xs)).toBeCloseTo(0)
    }
    expect(BAR_SHARE).toBeLessThan(1)
    const lights = buildFloodlights(spec)
    expect(lights.sources).toHaveLength(2 * BAR_SOURCES.length)
    for (const source of lights.sources) {
      // Looking down and toward the field.
      expect(source.aim[1]).toBeLessThan(0)
      expect(source.aim[2] * source.head[2]).toBeLessThan(0)
    }
    expect(lights.lamps.length).toBeGreaterThan(0)
    expect(lights.overhead).not.toBeNull()
  })

  it('every lamp sits on the field side of its bar', () => {
    const lights = buildFloodlights(withBars())
    for (let i = 0; i < lights.glows.length / 3; i++) {
      const z = lights.glows[i * 3 + 2]
      const bar = lightBarPath(withBars(), z < 0 ? 'west' : 'east')!
      const barZ = Math.max(...bar.map((p) => Math.abs(p[2])))
      expect(Math.abs(z)).toBeLessThan(barZ + 0.01)
    }
  })

  it('no stands on a side: no bar there', () => {
    const spec = withBars()
    spec.tiers = spec.tiers.map((tier) => ({
      ...tier,
      sections: tier.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'east' ? { ...s, enabled: false } : s)),
    }))
    expect(lightBarPath(spec, 'east')).toBeNull()
    expect(buildFloodlights(spec).sources).toHaveLength(BAR_SOURCES.length)
  })
})
