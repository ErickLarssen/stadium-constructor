import { describe, expect, it } from 'vitest'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { checkFeasibility } from './feasibility'
import { checkSite, overflowText, SITE_SIDES, siteEdges, siteMargins, siteOverflow, siteRanges, stadiumExtents, startingSite } from './site'
import { SITE_LIMITS, siteInLimits } from './siteLimits'
import { createDefaultSpec, stadiumSpecSchema, type StadiumSpec } from './spec'
import { reservedBox } from './surroundingElements'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { createLargeStadiumSpec } from './testStadiums'

const lot = (length: number, width: number, offsetX = 0, offsetZ = 0) => ({ length, width, offsetX, offsetZ })

describe('stadiumExtents', () => {
  it('holds at least the field and its run-off', () => {
    const spec = createDefaultSpec()
    const ext = stadiumExtents(spec)
    for (const side of SITE_SIDES) expect(ext[side]).toBeGreaterThan(spec.field.width / 2)
    expect(ext.north).toBeGreaterThan(spec.field.length / 2 + spec.field.runoff)
  })

  it('grows with more rows and with a deep facade', () => {
    const spec = createDefaultSpec()
    const more: StadiumSpec = { ...spec, tiers: spec.tiers.map((tier) => ({ ...tier, rows: tier.rows + 10 })) }
    expect(stadiumExtents(more).north).toBeGreaterThan(stadiumExtents(spec).north)
  })

  it('counts the stays of mast roofs', () => {
    const spec = createDefaultSpec()
    const flat: StadiumSpec = { ...spec, roof: { ...spec.roof, coverage: 'full', style: 'flat', structure: undefined } }
    const masts: StadiumSpec = { ...flat, roof: { ...flat.roof, structure: 'masts' } }
    expect(stadiumExtents(masts).east).toBeGreaterThan(stadiumExtents(flat).east)
  })

  it('works on every template', () => {
    for (const template of STADIUM_TEMPLATES) {
      const ext = stadiumExtents(createFromTemplate(template.id))
      for (const side of SITE_SIDES) expect(Number.isFinite(ext[side])).toBe(true)
    }
  })
})

describe('lot margins', () => {
  it('measures the room on each side, and the overflow', () => {
    const ext = { north: 100, south: 100, east: 80, west: 80 }
    expect(siteEdges(lot(300, 200, 20, -10))).toEqual({ north: 170, south: 130, east: 90, west: 110 })
    expect(siteMargins(lot(300, 200, 20, -10), ext)).toEqual({ north: 70, south: 30, east: 10, west: 30 })
    expect(siteMargins(lot(180, 200), ext).north).toBe(-10)
    expect(overflowText({ north: -10, south: -10, east: 5, west: -2.5 })).toBe('10 m do lado norte, 10 m do lado sul e 3 m do lado oeste')
  })

  it('starts with the stadium plus room on each side, inside the limits', () => {
    const spec = createLargeStadiumSpec()
    const site = startingSite(stadiumExtents(spec))
    expect(siteInLimits(site)).toBe(true)
    const margins = siteMargins(site, stadiumExtents(spec))
    for (const side of SITE_SIDES) expect(margins[side]).toBeGreaterThanOrEqual(15)
    expect(site.length % 10).toBe(0)
    expect(siteOverflow({ ...spec, site })).toBe(0)
  })

  it('blocks in the feasibility list only when the stadium passes the lot', () => {
    const spec = createDefaultSpec()
    expect(checkSite({ ...spec, site: startingSite(stadiumExtents(spec)) })).toEqual([])
    const tight = { ...spec, site: lot(SITE_LIMITS.min, SITE_LIMITS.min) }
    const [result] = checkSite(tight)
    expect(result.level).toBe('block')
    expect(result.message).toContain('não cabe no lote')
    expect(checkFeasibility(tight).some((r) => r.id === 'site-overflow')).toBe(true)
  })
})

describe('siteRanges', () => {
  it('keeps the sliders where the stadium still fits', () => {
    const ext = { north: 100, south: 100, east: 80, west: 80 }
    const ranges = siteRanges(lot(300, 200), ext)
    expect(ranges.length.min).toBe(200)
    expect(ranges.width.min).toBe(160)
    expect(ranges.offsetX).toMatchObject({ min: -50, max: 50 })
    expect(ranges.offsetZ).toMatchObject({ min: -20, max: 20 })
    expect(ranges.length.max).toBe(2 * SITE_LIMITS.reach)
  })

  it('never shuts out the current value of a lot that is already too small', () => {
    const ranges = siteRanges(lot(150, 150, 5), { north: 100, south: 100, east: 80, west: 80 })
    expect(ranges.length.min).toBeLessThanOrEqual(150)
    expect(ranges.offsetX.min).toBeLessThanOrEqual(5)
    expect(ranges.offsetX.max).toBeGreaterThanOrEqual(5)
  })
})

describe('lot in the spec', () => {
  it('is optional, checked against the limits, and goes through the link', () => {
    const spec = createDefaultSpec()
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    const site = lot(400, 300, 20, -15)
    expect(stadiumSpecSchema.safeParse({ ...spec, site }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...spec, site: lot(100, 300) }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse({ ...spec, site: lot(900, 300, 100) }).success).toBe(false)
    const back = specFromLinkData(specToLinkData({ ...spec, site }))
    expect(back.ok && back.spec.site).toEqual(site)
  })

  it('pushes the surroundings out past the lot', () => {
    const spec = createDefaultSpec()
    const box = reservedBox(spec)
    const wide = reservedBox({ ...spec, site: lot(2 * box.halfLength + 100, 2 * box.halfWidth + 60) })
    expect(wide.halfLength).toBeGreaterThan(box.halfLength + 40)
    expect(wide.halfWidth).toBeGreaterThan(box.halfWidth + 20)
  })
})
