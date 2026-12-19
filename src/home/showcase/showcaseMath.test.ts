import { describe, expect, it } from 'vitest'
import { approach, cameraDistance, idleDrift, MAX_SPIN, pointerToParallax, throwSpin } from './showcaseMath'

describe('3D stadium of the home: pointer and turning', () => {
  it('approach eases toward the target without passing it', () => {
    expect(approach(0, 10, 0, 2)).toBe(0)
    const step = approach(0, 10, 0.1, 2)
    expect(step).toBeGreaterThan(0)
    expect(step).toBeLessThan(10)
    expect(approach(0, 10, 100, 2)).toBeCloseTo(10)
    expect(approach(0, 10, -1, 2)).toBe(0)
  })

  it('the pointer maps to -1..1, y up, clamped outside the box', () => {
    const box = { left: 100, top: 100, width: 200, height: 100 }
    expect(pointerToParallax(200, 150, box)).toEqual([0, 0])
    expect(pointerToParallax(100, 100, box)).toEqual([-1, 1])
    expect(pointerToParallax(999, 999, box)).toEqual([1, -1])
  })

  it('the idle sway stays small', () => {
    for (let t = 0; t < 200; t += 3.7) {
      const [x, y] = idleDrift(t)
      expect(Math.abs(x)).toBeLessThanOrEqual(0.47)
      expect(Math.abs(y)).toBeLessThanOrEqual(0.25)
    }
  })

  it('a throw keeps the drag direction, never faster than the limit', () => {
    expect(throwSpin(0.1)).toBeGreaterThan(0)
    expect(throwSpin(-0.1)).toBeLessThan(0)
    expect(throwSpin(100)).toBe(MAX_SPIN)
    expect(throwSpin(-100)).toBe(-MAX_SPIN)
  })

  it('the camera backs off for a bigger stadium and for a narrow screen', () => {
    const wide = cameraDistance(150, 50, 30, 16 / 9)
    expect(cameraDistance(300, 50, 30, 16 / 9)).toBeGreaterThan(wide)
    expect(cameraDistance(150, 50, 30, 9 / 16)).toBeGreaterThan(wide)
  })
})
