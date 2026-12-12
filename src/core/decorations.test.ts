import { describe, expect, it } from 'vitest'
import {
  buildDuneBand,
  buildGeometricScreen,
  buildTentCrown,
  DECORATION_OFFSET,
  type DecorationTheme,
  DUNE_AMPLITUDE,
  DUNE_BAND,
  duneWaveAt,
  GEOMETRIC_TILE,
  geometricMaskAt,
  TENT_HIGH,
  TENT_SPACING,
} from './decorations'
import { facadeSkin, skinLength } from './facadeSkin'
import { STYLE_OFFSET } from './facadeStyles'
import { STYLE_DEPTH } from './catalog/facadeDepth'
import { buildLedFacade, FACADE_OFFSET, ledOffset } from './ledFacade'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

function withTheme(theme: DecorationTheme, shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.decoration = { theme }
  return spec
}

const radius = (positions: Float32Array, i: number) => Math.hypot(positions[i], positions[i + 2])

describe('spec', () => {
  it('accepts the three themes, refuses others; old stadiums have none', () => {
    for (const theme of ['geometric', 'tent', 'dune'] as DecorationTheme[]) expect(stadiumSpecSchema.safeParse(withTheme(theme)).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withTheme('tent'), decoration: { theme: 'castle' } }).success).toBe(false)
    const old = createLargeStadiumSpec()
    expect(buildTentCrown(old).light.positions.length + buildDuneBand(old).positions.length + buildGeometricScreen(old).positions.length).toBe(0)
  })
})

describe('geometric pattern', () => {
  it('repeats every tile, is symmetric, and is mostly open', () => {
    let solid = 0
    // 64 samples per tile: none falls exactly on a line edge (where rounding could flip it).
    const n = 64
    for (let i = 0; i < n; i++) {
      for (let j = 0; j < n; j++) {
        const u = ((i + 0.5) / n) * GEOMETRIC_TILE
        const v = ((j + 0.5) / n) * GEOMETRIC_TILE
        const here = geometricMaskAt(u, v)
        expect(geometricMaskAt(u + GEOMETRIC_TILE * 3, v - GEOMETRIC_TILE)).toBe(here)
        expect(geometricMaskAt(GEOMETRIC_TILE - u, v)).toBe(here)
        expect(geometricMaskAt(v, u)).toBe(here)
        if (here) solid++
      }
    }
    expect(solid / (n * n)).toBeGreaterThan(0.15)
    expect(solid / (n * n)).toBeLessThan(0.6)
  })

  it('the screen is the skin, outside the facade style pieces, facing out', () => {
    const screen = buildGeometricScreen(withTheme('geometric'))
    expect(screen.positions.length).toBeGreaterThan(0)
    expect(allTrianglesFaceTheirNormals(screen)).toBe(true)
    expect(DECORATION_OFFSET).toBeGreaterThan(STYLE_OFFSET + STYLE_DEPTH / 2)
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}`, () => {
    it('tent: peaks above the top, facing out, as many as the outline asks for', () => {
      const spec = withTheme('tent', shape)
      const sections = facadeSkin(spec, DECORATION_OFFSET)
      const top = Math.min(...sections.map((s) => s.top))
      const highest = Math.max(...sections.map((s) => s.top))
      const { light, colored } = buildTentCrown(spec)
      for (const mesh of [light, colored]) {
        expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
        for (let i = 0; i < mesh.positions.length; i += 3) {
          expect(mesh.positions[i + 1]).toBeGreaterThanOrEqual(top - 1e-6)
          expect(mesh.positions[i + 1]).toBeLessThanOrEqual(highest + TENT_HIGH + 1e-6)
          expect(mesh.normals[i] * mesh.positions[i] + mesh.normals[i + 2] * mesh.positions[i + 2]).toBeGreaterThan(0)
        }
      }
      const peaks = (light.positions.length + colored.positions.length) / 9
      const expected = sections.reduce((sum, s) => sum + skinLength(s), 0) / TENT_SPACING
      expect(peaks).toBeGreaterThan(expected * 0.8)
      expect(peaks).toBeLessThan(expected * 1.3)
    })

    it('dunes: a band from below the top up to the waves, facing out, in sand layers', () => {
      const spec = withTheme('dune', shape)
      const sections = facadeSkin(spec, DECORATION_OFFSET)
      const highest = Math.max(...sections.map((s) => s.top))
      const lowest = Math.min(...sections.map((s) => s.top))
      const band = buildDuneBand(spec)
      expect(band.positions.length).toBeGreaterThan(0)
      expect(band.colors.length).toBe(band.positions.length)
      expect(allTrianglesFaceTheirNormals(band)).toBe(true)
      for (let i = 0; i < band.positions.length; i += 3) {
        expect(band.positions[i + 1]).toBeGreaterThanOrEqual(lowest - DUNE_BAND - 1e-6)
        expect(band.positions[i + 1]).toBeLessThanOrEqual(highest + DUNE_AMPLITUDE + 1e-6)
      }
    })
  })
}

describe('dune wave', () => {
  it('between 0 and the amplitude, and the same at the same place (no steps between sections)', () => {
    for (let a = 0; a < 2 * Math.PI; a += 0.01) {
      const h = duneWaveAt(Math.cos(a) * 100, Math.sin(a) * 80)
      expect(h).toBeGreaterThanOrEqual(0)
      expect(h).toBeLessThanOrEqual(DUNE_AMPLITUDE)
      // Only the direction counts: the same at any distance along it.
      expect(duneWaveAt(Math.cos(a) * 50, Math.sin(a) * 40)).toBeCloseTo(h)
    }
  })
})

describe('with the LED facade', () => {
  it('the LED stays outside any decoration', () => {
    expect(ledOffset({ decoration: { theme: 'dune' } })).toBeGreaterThan(DECORATION_OFFSET)
    expect(ledOffset({})).toBe(FACADE_OFFSET)
    const spec = { ...withTheme('geometric'), lighting: { facade: { pattern: 'solid' as const } } }
    const led = buildLedFacade(spec)
    const screen = buildGeometricScreen(spec)
    expect(radius(led.positions, 0)).toBeGreaterThan(radius(screen.positions, 0))
  })
})
