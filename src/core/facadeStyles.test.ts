import { describe, expect, it } from 'vitest'
import { facadeSkin, skinLength, skinMesh, skinPoint, SKIN_BOTTOM } from './facadeSkin'
import {
  buildFacadePieces,
  CUSHION_HEIGHT,
  CUSHION_WIDTH,
  facadeColor,
  type FacadeStyleName,
  MULLION_SPACING,
  STYLE_OFFSET,
  TRUSS_BAY,
  TRUSS_LEVEL,
} from './facadeStyles'
import { STYLE_DEPTH } from './catalog/facadeDepth'
import { buildLedFacade, FACADE_OFFSET } from './ledFacade'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { createDefaultSpec, stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

function withFacade(style: FacadeStyleName, shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.facade = { style }
  return spec
}

const STYLES: FacadeStyleName[] = ['concrete', 'metal', 'cushions', 'truss', 'glass']

describe('spec', () => {
  it('accepts every style, with or without a color; refuses unknown ones', () => {
    for (const style of STYLES) expect(stadiumSpecSchema.safeParse(withFacade(style)).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withFacade('metal'), facade: { style: 'metal', color: '#123456' } }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withFacade('metal'), facade: { style: 'marble' } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...withFacade('metal'), facade: { style: 'metal', color: 'blue' } }).success).toBe(false)
  })

  it('an old stadium (no facade block) is still valid and has no facade', () => {
    const spec = createLargeStadiumSpec()
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(buildFacadePieces(spec).sections).toEqual([])
  })

  it('colors: chosen one, or the default of the style (club colors for metal and truss)', () => {
    const colors = { primary: '#112233', secondary: '#445566', seat: '#778899' }
    expect(facadeColor({ style: 'metal' }, colors)).toBe('#112233')
    expect(facadeColor({ style: 'truss' }, colors)).toBe('#445566')
    expect(facadeColor({ style: 'glass', color: '#abcdef' }, colors)).toBe('#abcdef')
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}: skin`, () => {
    const spec = withFacade('concrete', shape)
    const sections = facadeSkin(spec, STYLE_OFFSET)

    it('all around the stadium, facing out, from the plinth to the top; texture in meters', () => {
      const mesh = skinMesh(sections)
      expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
      const quarters = new Set<string>()
      for (let i = 0; i < mesh.positions.length; i += 3) {
        const [x, y, z] = [mesh.positions[i], mesh.positions[i + 1], mesh.positions[i + 2]]
        expect(mesh.normals[i] * x + mesh.normals[i + 2] * z).toBeGreaterThan(0)
        expect(y).toBeGreaterThanOrEqual(SKIN_BOTTOM - 1e-6)
        // v is meters above the plinth.
        expect(mesh.uvs[(i / 3) * 2 + 1]).toBeCloseTo(y - SKIN_BOTTOM)
        quarters.add(`${x >= 0}${z >= 0}`)
      }
      expect(quarters.size).toBe(4)
      // u is meters along the outline: the largest u of a section is its length.
      const maxU = Math.max(...Array.from(mesh.uvs).filter((_, i) => i % 2 === 0))
      expect(maxU).toBeCloseTo(Math.max(...sections.map(skinLength)))
    })

    it('skinPoint walks along the outline', () => {
      for (const section of sections) {
        const start = skinPoint(section, 0, 1).position
        const end = skinPoint(section, skinLength(section), 1).position
        expect(start[0]).toBeCloseTo(section.points[0][0])
        expect(end[2]).toBeCloseTo(section.points[section.points.length - 1][2])
      }
    })
  })
}

describe('pieces', () => {
  const area = (spec: StadiumSpec) => facadeSkin(spec, STYLE_OFFSET).reduce((sum, s) => sum + skinLength(s) * (s.top - s.bottom), 0)

  it('concrete and metal: just the skin', () => {
    expect(buildFacadePieces(withFacade('concrete')).pieces.length).toBe(0)
    expect(buildFacadePieces(withFacade('metal')).pieces.length).toBe(0)
  })

  it('as many pieces as the area asks for (cushions, truss bays, glass uprights)', () => {
    const cushions = buildFacadePieces(withFacade('cushions')).pieces.length / 16
    expect(cushions).toBeGreaterThan((area(withFacade('cushions')) / (CUSHION_WIDTH * CUSHION_HEIGHT)) * 0.8)
    expect(cushions).toBeLessThan((area(withFacade('cushions')) / (CUSHION_WIDTH * CUSHION_HEIGHT)) * 1.3)
    // Truss: about 4 bars per bay (upright, chord, two diagonals).
    const bars = buildFacadePieces(withFacade('truss')).pieces.length / 16
    expect(bars).toBeGreaterThan((area(withFacade('truss')) / (TRUSS_BAY * TRUSS_LEVEL)) * 3.5)
    const frame = buildFacadePieces(withFacade('glass')).pieces.length / 16
    const perimeter = facadeSkin(withFacade('glass'), STYLE_OFFSET).reduce((sum, s) => sum + skinLength(s), 0)
    expect(frame).toBeGreaterThan(perimeter / MULLION_SPACING)
  })

  for (const style of ['cushions', 'truss', 'glass'] as FacadeStyleName[]) {
    it(`${style}: every piece on the skin, between the plinth and the top, not past the LED`, () => {
      const spec = withFacade(style)
      const { sections, pieces } = buildFacadePieces(spec)
      const top = Math.max(...sections.map((s) => s.top))
      const ledRadius = (x: number, z: number) => Math.hypot(x, z)
      for (let i = 0; i < pieces.length; i += 16) {
        const [x, y, z] = [pieces[i + 12], pieces[i + 13], pieces[i + 14]]
        expect(y).toBeGreaterThanOrEqual(SKIN_BOTTOM - 0.5)
        expect(y).toBeLessThanOrEqual(top + 0.5)
        expect(ledRadius(x, z)).toBeGreaterThan(0)
        // How far it stands out: the outward axis (third column) is never deeper than STYLE_DEPTH.
        const depth = Math.hypot(pieces[i + 8], pieces[i + 9], pieces[i + 10])
        expect(depth / 2 + STYLE_OFFSET).toBeLessThan(STYLE_DEPTH + FACADE_OFFSET)
      }
    })
  }
})

describe('with the LED facade', () => {
  it('the LED goes outside the facade style', () => {
    const plain = { ...createLargeStadiumSpec(), lighting: { facade: { pattern: 'solid' as const } } }
    const styled = { ...plain, facade: { style: 'cushions' as const } }
    const radius = (spec: StadiumSpec) => {
      const led = buildLedFacade(spec)
      return Math.hypot(led.positions[0], led.positions[2])
    }
    expect(radius(styled)).toBeGreaterThan(radius(plain) + STYLE_DEPTH * 0.5)
  })

  it('the default stadium works too', () => {
    const spec = { ...createDefaultSpec(), facade: { style: 'glass' as const } }
    expect(buildFacadePieces(spec).pieces.length).toBeGreaterThan(0)
  })
})
