import { describe, expect, it } from 'vitest'
import { DAY, DAY_NIGHT_SECONDS, mixColor, NIGHT, sceneLight, stepAmount } from './dayNight'

describe('day and night', () => {
  it('the ends are the day and the night', () => {
    expect(sceneLight(0)).toEqual(DAY)
    expect(sceneLight(1)).toEqual(NIGHT)
    expect(sceneLight(-1)).toEqual(DAY)
    expect(sceneLight(2)).toEqual(NIGHT)
  })

  it('gets darker all the way; the sky goes away halfway', () => {
    let last = Infinity
    for (let t = 0; t <= 1; t += 0.1) {
      const light = sceneLight(t)
      expect(light.ambientIntensity + light.sunIntensity).toBeLessThan(last)
      last = light.ambientIntensity + light.sunIntensity
    }
    expect(sceneLight(0.49).sky).toBe(true)
    expect(sceneLight(0.51).sky).toBe(false)
  })

  it('mixes colors', () => {
    expect(mixColor('#000000', '#ffffff', 0.5)).toBe('#808080')
    expect(mixColor('#102030', '#102030', 0.7)).toBe('#102030')
  })

  it('the change takes DAY_NIGHT_SECONDS and stops at the ends', () => {
    expect(stepAmount(0, true, DAY_NIGHT_SECONDS / 2)).toBeCloseTo(0.5)
    expect(stepAmount(0.9, true, 1)).toBe(1)
    expect(stepAmount(0.1, false, 1)).toBe(0)
  })
})
