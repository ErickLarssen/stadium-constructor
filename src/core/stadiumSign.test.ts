import { describe, expect, it } from 'vitest'
import { DECORATION_OFFSET } from './decorations'
import { facadeSkin, skinLength } from './facadeSkin'
import { ledOffset } from './ledFacade'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { stadiumSpecSchema, type StadiumShape, type StadiumSpec } from './spec'
import { buildStadiumSign, hasMainWall, SIGN_CREST_GAP, SIGN_CREST_SCALE, SIGN_HEIGHT, SIGN_MARGIN, SIGN_MAX_WIDTH, signPictureLayout, signSides, signSize, signTexts } from './stadiumSign'
import { createLargeStadiumSpec } from './testStadiums'

const ASPECT = 8

function withSign(sides: 'main' | 'all', shape: StadiumShape = 'rounded'): StadiumSpec {
  const spec = createLargeStadiumSpec()
  spec.layout = { ...spec.layout, shape }
  spec.sign = { sides }
  return spec
}

/** Which side (by world direction) each vertex is on. */
function sidesOf(positions: Float32Array): Set<string> {
  const sides = new Set<string>()
  for (let i = 0; i < positions.length; i += 3) {
    const [x, z] = [positions[i], positions[i + 2]]
    sides.add(Math.abs(x) > Math.abs(z) ? (x > 0 ? 'north' : 'south') : z > 0 ? 'east' : 'west')
  }
  return sides
}

describe('spec', () => {
  it('accepts main and all, refuses others; old stadiums have no sign', () => {
    expect(stadiumSpecSchema.safeParse(withSign('main')).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withSign('all')).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...withSign('all'), sign: { sides: 'north' } }).success).toBe(false)
    expect(buildStadiumSign(createLargeStadiumSpec(), ASPECT).positions.length).toBe(0)
  })

  it('main is the west side; all is the four sides', () => {
    expect(signSides('main')).toEqual(['west'])
    expect(new Set(signSides('all'))).toEqual(new Set(['west', 'north', 'east', 'south']))
  })
})

describe('size', () => {
  it('letters up to SIGN_HEIGHT; a long name gets smaller letters to fit the side', () => {
    expect(signSize(5, 200, 40)).toEqual({ width: 5 * SIGN_HEIGHT, height: SIGN_HEIGHT })
    const long = signSize(40, 100, 40)
    expect(long.width).toBeCloseTo(100 * SIGN_MAX_WIDTH)
    expect(long.height).toBeLessThan(SIGN_HEIGHT)
    expect(long.width / long.height).toBeCloseTo(40)
    // A low wall: smaller letters.
    expect(signSize(5, 200, 6).height).toBeLessThan(SIGN_HEIGHT)
  })

  it('no text (aspect 0): nothing', () => {
    expect(buildStadiumSign(withSign('all'), 0).positions.length).toBe(0)
  })
})

for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as StadiumShape[]) {
  describe(`${shape}`, () => {
    it('main: only on the west side; all: on the four sides', () => {
      expect(sidesOf(buildStadiumSign(withSign('main', shape), ASPECT).positions)).toEqual(new Set(['west']))
      expect(sidesOf(buildStadiumSign(withSign('all', shape), ASPECT).positions)).toEqual(new Set(['west', 'north', 'east', 'south']))
    })

    it('centered, within the side, below the top, facing out, text left to right from outside', () => {
      const spec = withSign('all', shape)
      const sign = buildStadiumSign(spec, ASPECT)
      expect(allTrianglesFaceTheirNormals(sign)).toBe(true)
      const sections = facadeSkin(spec, 0).filter((s) => s.placement.kind === 'side')
      const top = Math.max(...sections.map((s) => s.top))
      for (let i = 0; i < sign.positions.length; i += 3) {
        expect(sign.positions[i + 1]).toBeLessThanOrEqual(top - SIGN_MARGIN + 1e-6)
        expect(sign.positions[i + 1]).toBeGreaterThan(0)
        expect(sign.normals[i] * sign.positions[i] + sign.normals[i + 2] * sign.positions[i + 2]).toBeGreaterThan(0)
      }
      // West side: seen from outside (from -z looking at +z), right is -x; u must grow toward -x.
      const west = buildStadiumSign(withSign('main', shape), ASPECT)
      let left = { x: Infinity, u: 0 }
      let right = { x: -Infinity, u: 0 }
      for (let i = 0; i < west.positions.length / 3; i++) {
        const x = west.positions[i * 3]
        if (x < left.x) left = { x, u: west.uvs[i * 2] }
        if (x > right.x) right = { x, u: west.uvs[i * 2] }
      }
      expect(left.u).toBeGreaterThan(right.u)
      // Centered on the side, and at most SIGN_MAX_WIDTH of it.
      const xs = Array.from({ length: west.positions.length / 3 }, (_, i) => west.positions[i * 3])
      expect(Math.max(...xs) + Math.min(...xs)).toBeCloseTo(0, 1)
      const westSkin = sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'west')!
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(skinLength(westSkin) * SIGN_MAX_WIDTH + 1e-6)
    })
  })
}

describe('outside everything else', () => {
  it('outside the LED and the decoration', () => {
    const plain = withSign('main')
    const decorated = { ...plain, decoration: { theme: 'geometric' as const } }
    const distance = (spec: StadiumSpec) => {
      const sign = buildStadiumSign(spec, ASPECT)
      return Math.abs(sign.positions[2])
    }
    expect(ledOffset(decorated)).toBeGreaterThan(DECORATION_OFFSET)
    expect(distance(decorated)).toBeGreaterThan(distance(plain) + DECORATION_OFFSET * 0.9)
  })

  it('the main wall exists in the test stadium', () => {
    expect(hasMainWall(createLargeStadiumSpec())).toBe(true)
  })
})

describe('with the club crest', () => {
  it('the crest goes left of the name, taller than the letters; the whole sign still fits the wall', () => {
    expect(signPictureLayout(1000, 184, false)).toEqual({ width: 1000, height: 184, tall: 1, crest: null, textX: 500, textY: 92 })
    const withCrest = signPictureLayout(1000, 184, true)
    const size = 184 * SIGN_CREST_SCALE
    expect(withCrest.crest).toEqual({ x: 0, y: 0, size })
    expect(withCrest.height).toBeCloseTo(size)
    expect(withCrest.tall).toBe(SIGN_CREST_SCALE)
    // The text starts after the crest and its gap, centered on it.
    expect(withCrest.textX - 500).toBeCloseTo(size + 184 * SIGN_CREST_GAP)
    expect(withCrest.textY).toBeCloseTo(size / 2)
    // Same letters as without the crest, while the side has room.
    const plain = signSize(1000 / 184, 400, 30)
    const tall = signSize(withCrest.width / withCrest.height, 400, 30, withCrest.tall)
    expect(tall.height / SIGN_CREST_SCALE).toBeCloseTo(plain.height)
    // A wider picture still fits the side: signSize keeps it within SIGN_MAX_WIDTH.
    for (const sideLength of [40, 105]) {
      const fitted = signSize(withCrest.width / withCrest.height, sideLength, 30, withCrest.tall)
      expect(fitted.width).toBeLessThanOrEqual(sideLength * SIGN_MAX_WIDTH + 1e-9)
    }
  })
})

describe('sign colors and free texts (phase 27, step 5)', () => {
  it('each side: its own text, or the stadium name when empty; only the chosen sides', () => {
    const spec = withSign('all')
    spec.meta = { ...spec.meta, stadiumName: 'Estádio da Ladeira' }
    spec.sign = { sides: 'all', texts: { north: 'Cervejaria Fictícia', east: '   ' } }
    expect(signTexts(spec)).toEqual([
      { side: 'west', text: 'Estádio da Ladeira' },
      { side: 'north', text: 'Cervejaria Fictícia' },
      { side: 'east', text: 'Estádio da Ladeira' },
      { side: 'south', text: 'Estádio da Ladeira' },
    ])
    expect(signTexts({ ...spec, sign: { ...spec.sign, sides: 'main' } })).toEqual([{ side: 'west', text: 'Estádio da Ladeira' }])
    // Without a name, only the sides with their own text.
    expect(signTexts({ ...spec, meta: { ...spec.meta, stadiumName: ' ' } }).map((e) => e.side)).toEqual(['north'])
  })

  it('one strip per side, each with its own width (within the share of the side)', () => {
    const spec = withSign('all')
    const short = buildStadiumSign(spec, 3, 1, 'north')
    const long = buildStadiumSign(spec, 12, 1, 'north')
    expect(sidesOf(short.positions)).toEqual(new Set(['north']))
    const widthOf = (positions: Float32Array) => {
      let min = Infinity
      let max = -Infinity
      for (let i = 2; i < positions.length; i += 3) {
        min = Math.min(min, positions[i])
        max = Math.max(max, positions[i])
      }
      return max - min
    }
    expect(widthOf(long.positions)).toBeGreaterThan(widthOf(short.positions))
    const north = facadeSkin(spec, ledOffset(spec)).find((s) => s.placement.kind === 'side' && s.placement.side === 'north')!
    expect(widthOf(buildStadiumSign(spec, 100, 1, 'north').positions)).toBeLessThanOrEqual(skinLength(north) * SIGN_MAX_WIDTH + 0.5)
  })

  it('schema: colors and texts up to 30 characters', () => {
    const spec = withSign('all')
    spec.sign = { sides: 'all', textColor: '#ffcc00', background: '#15171a', texts: { west: 'Arena do Vale', south: 'A'.repeat(30) } }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, sign: { sides: 'all', texts: { west: 'A'.repeat(31) } } }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...spec, sign: { sides: 'all', background: 'black' } }).success).toBe(false)
  })
})
