import { describe, expect, it } from 'vitest'
import { DAY, DAY_NIGHT_SECONDS, FLOODLIGHT_INTENSITY, floodlightIntensity, mixColor, NIGHT, sceneLight, stepAmount, stepToward, SUNSET, SUNSET_DARKNESS, SUNSET_SUN_POSITION, timeOfDayTargets } from './dayNight'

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

describe('floodlights', () => {
  it('off by day, full at night; they light the night up', () => {
    expect(floodlightIntensity(0)).toBe(0)
    expect(floodlightIntensity(1)).toBe(FLOODLIGHT_INTENSITY)
    expect(sceneLight(1, true).ambientIntensity).toBeGreaterThan(sceneLight(1).ambientIntensity)
    expect(sceneLight(0, true)).toEqual(DAY)
  })
})

describe('sunset (photo mode)', () => {
  it('targets of each time of day', () => {
    expect(timeOfDayTargets('day')).toEqual({ amount: 0, sunset: 0 })
    expect(timeOfDayTargets('night')).toEqual({ amount: 1, sunset: 0 })
    expect(timeOfDayTargets('sunset')).toEqual({ amount: SUNSET_DARKNESS, sunset: 1 })
  })

  it('without warmth, the day and night of before', () => {
    for (const t of [0, 0.3, 0.7, 1]) expect(sceneLight(t, true, 0)).toEqual(sceneLight(t, true))
  })

  it('full sunset: low orange sun, warm light, the sky still drawn, floodlights lit a little', () => {
    const light = sceneLight(SUNSET_DARKNESS, false, 1)
    expect(light.sunPosition).toEqual(SUNSET_SUN_POSITION)
    expect(light.sunColor).toBe(SUNSET.sunColor)
    expect(light.background).toBe(SUNSET.background)
    expect(light.sky).toBe(true)
    // The sun is low: much lower than the day sun, compared with how far it is.
    const height = (p: number[]) => p[1] / Math.hypot(...p)
    expect(height(light.sunPosition)).toBeLessThan(height(DAY.sunPosition) / 3)
    // Red above blue in the sun color.
    expect(parseInt(light.sunColor.slice(1, 3), 16)).toBeGreaterThan(parseInt(light.sunColor.slice(5, 7), 16) + 100)
    expect(floodlightIntensity(SUNSET_DARKNESS)).toBeGreaterThan(0)
    expect(floodlightIntensity(SUNSET_DARKNESS)).toBeLessThan(FLOODLIGHT_INTENSITY / 2)
  })

  it('from sunset to night, the light ends exactly at night', () => {
    expect(sceneLight(1, true, 1)).toEqual(sceneLight(1, true))
    expect(sceneLight(1, false, 0.5)).toEqual(NIGHT)
  })

  it('half way from day to sunset stays between them', () => {
    const half = sceneLight(SUNSET_DARKNESS / 2, false, 0.5)
    expect(half.sunPosition[1]).toBeLessThan(DAY.sunPosition[1])
    expect(half.sunPosition[1]).toBeGreaterThan(SUNSET_SUN_POSITION[1])
  })

  it('stepToward moves at the speed of the day/night change and stops at the target', () => {
    expect(stepToward(0, SUNSET_DARKNESS, DAY_NIGHT_SECONDS / 10)).toBeCloseTo(0.1)
    expect(stepToward(0.3, SUNSET_DARKNESS, 1)).toBe(SUNSET_DARKNESS)
    expect(stepToward(1, SUNSET_DARKNESS, 1)).toBe(SUNSET_DARKNESS)
    expect(stepToward(0.5, 0.5, 1)).toBe(0.5)
  })
})
