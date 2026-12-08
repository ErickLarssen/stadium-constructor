import { describe, expect, it } from 'vitest'
import { SUN_POSITION, SUNSET_DARKNESS, SUNSET_SUN_POSITION } from './dayNight'
import { defaultShadows, SHADOW_MARGIN, shadowFrame, sunCastsShadows } from './photoShadow'

const BOUNDS = { halfLength: 140, halfWidth: 110, height: 45 }

describe('shadowFrame', () => {
  for (const [name, sun] of [
    ['day', SUN_POSITION],
    ['sunset', SUNSET_SUN_POSITION],
  ] as const) {
    it(`${name}: the light stands toward the sun and its box holds the whole stadium`, () => {
      const frame = shadowFrame(BOUNDS, sun)
      const length = Math.hypot(...frame.position)
      // Same direction as the sun.
      const dot = frame.position.reduce((s, v, i) => s + v * sun[i], 0) / (length * Math.hypot(...sun))
      expect(dot).toBeCloseTo(1)
      // Every corner of the stadium box is inside the light's view: within the square, between near and far.
      for (const x of [-1, 1]) {
        for (const z of [-1, 1]) {
          for (const y of [0, BOUNDS.height]) {
            const p = [x * BOUNDS.halfLength, y, z * BOUNDS.halfWidth]
            const toward = frame.position.map((v) => v / length)
            const along = p.reduce((s, v, i) => s + v * toward[i], 0)
            const depth = length - along
            expect(depth).toBeGreaterThan(frame.near)
            expect(depth).toBeLessThan(frame.far)
            const across = Math.sqrt(Math.max(0, p.reduce((s, v) => s + v * v, 0) - along * along))
            expect(across).toBeLessThan(frame.halfSize)
          }
        }
      }
    })
  }

  it('grows with the stadium, with SHADOW_MARGIN around it', () => {
    const small = shadowFrame({ halfLength: 60, halfWidth: 40, height: 5 }, SUN_POSITION)
    const big = shadowFrame(BOUNDS, SUN_POSITION)
    expect(big.halfSize).toBeGreaterThan(small.halfSize)
    expect(small.halfSize).toBeGreaterThan(60 + SHADOW_MARGIN)
  })
})

describe('when the sun casts shadows', () => {
  it('only in photo mode, chosen, by day or at sunset', () => {
    expect(sunCastsShadows(true, true, 0)).toBe(true)
    expect(sunCastsShadows(true, true, SUNSET_DARKNESS)).toBe(true)
    expect(sunCastsShadows(true, true, 1)).toBe(false)
    expect(sunCastsShadows(false, true, 0)).toBe(false)
    expect(sunCastsShadows(true, false, 0)).toBe(false)
  })

  it('on by default, except at the low quality', () => {
    expect(defaultShadows('high')).toBe(true)
    expect(defaultShadows('medium')).toBe(true)
    expect(defaultShadows('low')).toBe(false)
  })
})
