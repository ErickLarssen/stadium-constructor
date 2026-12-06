import { describe, expect, it } from 'vitest'
import { bandsAlong, GRASS_BAND, grassPatternImage, isLightGrass } from './grassPattern'
import { createDefaultSpec, type GrassPattern, stadiumSpecSchema } from './spec'

const field = { length: 105, width: 68 }

describe('grass pattern', () => {
  it('plain: one color everywhere', () => {
    expect(grassPatternImage('plain', field, 50, 30).every((v) => v === 0)).toBe(true)
  })

  it('bands: an odd number (same at both ends), about 5.5 m each', () => {
    expect(bandsAlong(105) % 2).toBe(1)
    expect(bandsAlong(68) % 2).toBe(1)
    expect(105 / bandsAlong(105)).toBeGreaterThan(GRASS_BAND * 0.8)
    expect(105 / bandsAlong(105)).toBeLessThan(GRASS_BAND * 1.2)
  })

  it('stripes go from touchline to touchline and alternate along the pitch', () => {
    const band = field.length / bandsAlong(field.length)
    const x = -field.length / 2 + band * 0.5
    expect(isLightGrass('stripes', x, -30, field)).toBe(isLightGrass('stripes', x, 30, field))
    expect(isLightGrass('stripes', x, 0, field)).not.toBe(isLightGrass('stripes', x + band, 0, field))
  })

  it('checker alternates both ways', () => {
    const a = field.length / bandsAlong(field.length)
    const b = field.width / bandsAlong(field.width)
    const at = (i: number, j: number) => isLightGrass('checker', -field.length / 2 + a * (i + 0.5), -field.width / 2 + b * (j + 0.5), field)
    expect(at(0, 0)).not.toBe(at(1, 0))
    expect(at(0, 0)).not.toBe(at(0, 1))
    expect(at(0, 0)).toBe(at(1, 1))
  })

  it('circles: rings around the center spot', () => {
    expect(isLightGrass('circles', 1, 0, field)).toBe(false)
    expect(isLightGrass('circles', GRASS_BAND + 1, 0, field)).toBe(true)
    expect(isLightGrass('circles', 0, GRASS_BAND + 1, field)).toBe(true)
  })

  for (const pattern of ['stripes', 'checker', 'circles'] as GrassPattern[]) {
    it(`${pattern}: the same at both ends (symmetric) and about half light`, () => {
      const w = 210
      const h = 136
      const image = grassPatternImage(pattern, field, w, h)
      let light = 0
      for (let row = 0; row < h; row++) {
        for (let col = 0; col < w; col++) {
          light += image[row * w + col]
          expect(image[row * w + col]).toBe(image[row * w + (w - 1 - col)])
        }
      }
      expect(light / (w * h)).toBeGreaterThan(0.3)
      expect(light / (w * h)).toBeLessThan(0.7)
    })
  }

  it('schema: optional block', () => {
    const spec = createDefaultSpec()
    spec.pitch = { pattern: 'checker' }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    spec.pitch = { pattern: 'spiral' as never }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })
})
