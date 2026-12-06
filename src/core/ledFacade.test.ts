import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { aroundAt, buildLedFacade, FACADE_BOTTOM, ledPatternAt, PULSE_LOW, STRIPES, type LedPattern } from './ledFacade'
import { roofTopHeight, stadiumRoofSpans } from './roofGeometry'
import { resolvePlanLayout } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierTopHeight } from './tierLayout'

function withFacade(shape: StadiumShape = 'rounded', pattern: LedPattern = 'solid'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.lighting = { facade: { pattern } }
  return spec
}

describe('spec', () => {
  it('facade alone, floodlights alone or both; never an empty lighting block', () => {
    expect(stadiumSpecSchema.safeParse(withFacade()).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withFacade(), lighting: { floodlights: 'towers', facade: { pattern: 'waves' } } }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withFacade(), lighting: {} }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...withFacade(), lighting: { facade: { pattern: 'disco' } } }).success).toBe(false)
  })

  it('no skin without it', () => {
    expect(buildLedFacade(createLargeStadiumSpec()).positions.length).toBe(0)
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}: skin`, () => {
    for (const roof of ['none', 'partial'] as const) {
      it(`${roof} roof: outside the stadium, facing out, from the plinth to the top`, () => {
        const spec = withFacade(shape)
        spec.roof = { ...spec.roof, coverage: roof }
        delete spec.roof.sectionCoverage
        const skin = buildLedFacade(spec)
        expect(skin.positions.length).toBeGreaterThan(0)
        expect(allTrianglesFaceTheirNormals(skin)).toBe(true)
        expect(skin.heights.length).toBe(skin.positions.length / 3)
        const tiers = resolveTiers(spec.tiers)
        const spans = stadiumRoofSpans(tiers, spec.roof, resolvePlanLayout(spec))
        const top = Math.max(...tiers.map((t) => tierTopHeight(t)), ...spans.map(({ span }) => roofTopHeight(span, spec.roof.style)))
        let highest = 0
        for (let i = 0; i < skin.positions.length; i += 3) {
          const [x, y, z] = [skin.positions[i], skin.positions[i + 1], skin.positions[i + 2]]
          const [nx, ny, nz] = [skin.normals[i], skin.normals[i + 1], skin.normals[i + 2]]
          // Facing out: away from the center of the field.
          expect(nx * x + nz * z).toBeGreaterThan(0)
          expect(ny).toBe(0)
          expect(y).toBeGreaterThanOrEqual(FACADE_BOTTOM - 1e-6)
          expect(y).toBeLessThanOrEqual(top + 1e-6)
          highest = Math.max(highest, y)
          // height: 0 at the plinth .. 1 at the top of its section.
          const h = skin.heights[i / 3]
          expect(h).toBeGreaterThanOrEqual(-1e-6)
          expect(h).toBeLessThanOrEqual(1 + 1e-6)
        }
        // With a roof, the skin goes up its back.
        if (roof === 'partial') expect(highest).toBeGreaterThan(Math.max(...tiers.map((t) => tierTopHeight(t))))
        // All around: points in every quarter.
        const quarters = new Set<string>()
        for (let i = 0; i < skin.positions.length; i += 3) quarters.add(`${skin.positions[i] >= 0}${skin.positions[i + 2] >= 0}`)
        expect(quarters.size).toBe(4)
      })
    }
  })
}

describe('patterns', () => {
  it('solid: primary color, steady', () => {
    for (const t of [0, 1.3, 7]) expect(ledPatternAt('solid', 0.3, 0.6, t)).toEqual({ mix: 0, brightness: 1 })
  })

  it('gradient: primary at the bottom, secondary at the top', () => {
    expect(ledPatternAt('gradient', 0.2, 0, 3).mix).toBe(0)
    expect(ledPatternAt('gradient', 0.2, 1, 3).mix).toBe(1)
  })

  it('stripes: STRIPES pairs of stripes around, running with time', () => {
    let changes = 0
    let last = ledPatternAt('stripes', 0, 0.5, 0).mix
    for (let i = 1; i <= 4000; i++) {
      const mix = ledPatternAt('stripes', i / 4000, 0.5, 0).mix
      if (mix !== last) changes++
      last = mix
    }
    expect(changes).toBe(2 * STRIPES)
    const moved = [...Array(100)].some((_, i) => ledPatternAt('stripes', i / 100, 0.5, 0).mix !== ledPatternAt('stripes', i / 100, 0.5, 5).mix)
    expect(moved).toBe(true)
  })

  it('pulse: brightness between PULSE_LOW and 1', () => {
    const values = [...Array(200)].map((_, i) => ledPatternAt('pulse', 0, 0, i / 20).brightness)
    expect(Math.max(...values)).toBeCloseTo(1, 2)
    expect(Math.min(...values)).toBeCloseTo(PULSE_LOW, 2)
  })

  it('waves: moves between both colors, around and with time', () => {
    const values = [...Array(200)].map((_, i) => ledPatternAt('waves', i / 200, 0.5, 0).mix)
    expect(Math.min(...values)).toBeLessThan(0.05)
    expect(Math.max(...values)).toBeGreaterThan(0.95)
    expect(ledPatternAt('waves', 0.1, 0.5, 0).mix).not.toBeCloseTo(ledPatternAt('waves', 0.1, 0.5, 0.7).mix)
  })

  it('around the stadium: 0..1 by the angle around the center', () => {
    expect(aroundAt(0, -1)).toBeCloseTo(0.25)
    expect(aroundAt(1, 0)).toBeCloseTo(0.5)
    expect(aroundAt(0, 1)).toBeCloseTo(0.75)
  })
})

describe('default stadium', () => {
  it('has a skin too', () => {
    const spec = { ...createDefaultSpec(), lighting: { facade: { pattern: 'pulse' as const } } }
    expect(buildLedFacade(spec).positions.length).toBeGreaterThan(0)
  })
})
