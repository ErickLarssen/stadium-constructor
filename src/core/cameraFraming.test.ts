import { describe, expect, it } from 'vitest'
import { framingView, MIN_CAMERA_DISTANCE, stadiumBounds, zoomDistance } from './cameraFraming'
import { createDefaultSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

const WIDE = 1320 / 850 // notebook screen minus the panel

describe('stadiumBounds', () => {
  it('default stadium: field + 28 m of stands on each side, 10.6 m high', () => {
    expect(stadiumBounds(createDefaultSpec())).toEqual({ halfLength: 52.5 + 28, halfWidth: 34 + 28, height: expect.closeTo(10.6) })
  })

  it('counts the roof (higher and slightly wider)', () => {
    const spec = createDefaultSpec()
    spec.roof.coverage = 'full'
    const bounds = stadiumBounds(spec)
    expect(bounds.height).toBeGreaterThan(10.6 + 3.5)
    expect(bounds.halfLength).toBeGreaterThan(52.5 + 28)
  })

  it('ignores tiers with everything turned off', () => {
    const spec = createDefaultSpec()
    spec.tiers[0].sections = spec.tiers[0].sections.map((s) => ({ ...s, enabled: false }))
    expect(stadiumBounds(spec)).toEqual({ halfLength: 52.5 + 5, halfWidth: 34 + 5, height: 0 })
  })
})

describe('framingView', () => {
  const fov = 50

  it('opens the default stadium at a comfortable distance (~175 m)', () => {
    const view = framingView(stadiumBounds(createDefaultSpec()), fov, WIDE)
    expect(view.distance).toBeGreaterThan(150)
    expect(view.distance).toBeLessThan(190)
  })

  it('moves farther away for the big 3-tier stadium', () => {
    const small = framingView(stadiumBounds(createDefaultSpec()), fov, WIDE)
    const big = framingView(stadiumBounds(createLargeStadiumSpec()), fov, WIDE)
    expect(big.distance).toBeGreaterThan(small.distance * 1.3)
    expect(big.distance).toBeLessThan(big.maxDistance)
  })

  it('moves farther away on a narrow (portrait) screen', () => {
    const bounds = stadiumBounds(createDefaultSpec())
    expect(framingView(bounds, fov, 0.6).distance).toBeGreaterThan(framingView(bounds, fov, WIDE).distance)
  })

  it('puts the camera at that distance, above the ground, looking from the same side', () => {
    const view = framingView(stadiumBounds(createLargeStadiumSpec()), fov, WIDE)
    expect(Math.hypot(...view.position)).toBeCloseTo(view.distance)
    expect(view.position.every((v) => v > 0)).toBe(true)
  })

  it('never gets closer than the minimum, even with an empty stadium', () => {
    const view = framingView({ halfLength: 1, halfWidth: 1, height: 0 }, fov, WIDE)
    expect(view.distance).toBe(MIN_CAMERA_DISTANCE)
  })
})

describe('zoomDistance', () => {
  it('moves about 20% closer or farther per click', () => {
    expect(zoomDistance(100, 'in', 20, 400)).toBeCloseTo(80)
    expect(zoomDistance(100, 'out', 20, 400)).toBeCloseTo(125)
  })

  it('in then out comes back to the same place', () => {
    expect(zoomDistance(zoomDistance(150, 'in', 20, 400), 'out', 20, 400)).toBeCloseTo(150)
  })

  it('stops at the zoom limits', () => {
    expect(zoomDistance(22, 'in', 20, 400)).toBe(20)
    expect(zoomDistance(380, 'out', 20, 400)).toBe(400)
  })
})
