import { describe, expect, it } from 'vitest'
import { buildLandscape, LANDSCAPE_INNER, type Landscape, type LandscapePiece, LOW_QUALITY_AMOUNT, SEA_START } from './landscape'
import type { Environment } from './surroundings'

const ENVIRONMENTS: Environment[] = ['city', 'park', 'countryside', 'desert', 'mountains', 'coast']
const pieces = (l: Landscape): LandscapePiece[] => [...l.buildings, ...l.blocks, ...l.peaks, ...l.domes, ...l.trunks, ...l.roundCrowns, ...l.pineCrowns]

describe('distant landscape', () => {
  it('nothing without an environment', () => {
    expect(pieces(buildLandscape(undefined))).toEqual([])
  })

  for (const environment of ENVIRONMENTS) {
    it(`${environment}: the same every time, all of it out of the inner circle, fewer pieces on low quality`, () => {
      const landscape = buildLandscape(environment)
      expect(buildLandscape(environment)).toEqual(landscape)
      const all = pieces(landscape)
      expect(all.length).toBeGreaterThan(50)
      for (const p of all) {
        expect(Math.hypot(p.x, p.z)).toBeGreaterThanOrEqual(LANDSCAPE_INNER)
        expect(p.width).toBeGreaterThan(0)
        expect(p.height).toBeGreaterThan(0)
      }
      expect(pieces(buildLandscape(environment, LOW_QUALITY_AMOUNT)).length).toBeLessThan(all.length * 0.7)
    })
  }

  it('each environment has its own scenery', () => {
    expect(buildLandscape('city').buildings.length).toBeGreaterThan(300)
    expect(Math.max(...buildLandscape('city').buildings.map((b) => b.height))).toBeGreaterThan(80)
    expect(buildLandscape('mountains').peaks.length).toBeGreaterThan(50)
    expect(buildLandscape('mountains').pineCrowns.length).toBeGreaterThan(200)
    expect(buildLandscape('desert').domes.length).toBeGreaterThan(200)
    expect(buildLandscape('park').roundCrowns.length).toBeGreaterThan(1000)
    expect(buildLandscape('countryside').domes.length).toBeGreaterThan(30)
  })

  it('coast: the sea to the east, and no piece in it', () => {
    const coast = buildLandscape('coast')
    expect(coast.seaStart).toBe(SEA_START)
    for (const p of pieces(coast)) expect(p.z).toBeLessThan(SEA_START)
    expect(buildLandscape('city').seaStart).toBeNull()
  })

  it('snow caps sit on top of the tallest mountains', () => {
    const snow = buildLandscape('mountains').peaks.filter((p) => p.color === '#eef1f4')
    expect(snow.length).toBeGreaterThan(0)
    for (const cap of snow) expect(cap.y).toBeGreaterThan(400)
  })
})
