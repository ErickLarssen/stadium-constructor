import { describe, expect, it } from 'vitest'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { checkFeasibility } from './feasibility'
import { facadeSkin } from './facadeSkin'
import { resolvePlanLayout } from './sectionPlan'
import { checkSite, groundExtents, maxSunkenDepth, standsTop, overflowText, SITE_SIDES, siteEdges, siteMargins, siteNeeds, siteOverflow, siteRanges, stadiumExtents, startingSite, streetEntry, streetOverhangs } from './site'
import { groundLimit } from './siteCut'
import { buildStandColumns } from './standGeometry'
import { OVERHANG_THICKNESS, resolveTiers, tierTopHeight } from './tierLayout'
import { type SunkenFill, sunkenFill, LAKE_FREEBOARD, ENTRY_HEAD, pitEdgeRun, RETAINING_WALL, SITE_LIMITS, siteInLimits, SLOPE_RUN, STREET_CLEARANCE, STREET_REACH, SUNKEN_LIMITS } from './siteLimits'
import { fillFaces, footbridges, hillHeights, lakeLevel, pitEdge, stadiumFootprint, streetDoors, streetHole } from './sunkenSite'
import { lotEdges } from './siteCut'
import { insideOutline } from './stadiumFloor'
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

describe('streets (phase 32, step 2)', () => {
  const big = () => createLargeStadiumSpec()
  /** A lot whose north edge is `north` meters from the center, with room elsewhere. */
  const northAt = (spec: StadiumSpec, north: number, streets?: ('north' | 'south' | 'east' | 'west')[]) => {
    const all = stadiumExtents(spec)
    const south = Math.ceil(all.south) + 10
    return { ...spec, site: { length: north + south, width: Math.ceil(all.east + all.west) + 20, offsetX: (north - south) / 2, offsetZ: Math.round((all.east - all.west) / 2), ...(streets ? { streets } : {}) } }
  }

  it('lets only what is high pass the lot over a street, up to its far side', () => {
    const spec = big()
    const all = stadiumExtents(spec)
    const ground = groundExtents(spec)
    expect(ground.north).toBeLessThan(all.north)
    const need = siteNeeds({ ...spec, site: { ...lot(400, 400), streets: ['north'] } })
    expect(need.north).toBeCloseTo(Math.max(ground.north, all.north - STREET_REACH))
    expect(need.south).toBeCloseTo(all.south)
  })

  it('warns when the stadium hangs over the street, blocks without the street', () => {
    const spec = big()
    const north = Math.ceil(siteNeeds({ ...spec, site: { ...lot(400, 400), streets: ['north'] } }).north) + 1
    const over = northAt(spec, north, ['north'])
    const results = checkSite(over)
    expect(results.map((r) => r.id)).toEqual(['site-street-overhang'])
    expect(results[0].level).toBe('warning')
    expect(results[0].message).toContain('do lado norte')
    expect(streetOverhangs(over).north).toBeGreaterThan(0)
    expect(streetOverhangs(over).north).toBeLessThanOrEqual(STREET_REACH)
    const blocked = checkSite(northAt(spec, north))
    expect(blocked[0].level).toBe('block')
  })

  it('still blocks what is too low to hang over the street', () => {
    const spec = big()
    const ground = groundExtents(spec)
    const results = checkSite(northAt(spec, Math.floor(ground.north) - 3, ['north']))
    expect(results.find((r) => r.level === 'block')?.message).toContain('a mais de 5,5 m da rua')
  })

  it('cuts the stand at the lot line: rows past it hang', () => {
    const spec = big()
    const tier = resolveTiers(spec.tiers)[0]
    const plain = buildStandColumns(tier)
    const line = (plain[0].dStart + plain[plain.length - 1].dEnd) / 2
    const cut = buildStandColumns({ ...tier, groundTo: line })
    for (const column of cut) {
      if (column.dStart >= line - 1e-9) expect(column.bottom).toBeCloseTo(column.top - OVERHANG_THICKNESS)
      else expect(column.dEnd).toBeLessThanOrEqual(line + 1e-9)
    }
    expect(cut.some((c) => Math.abs(c.dStart - line) < 1e-9)).toBe(true)
  })

  it('finds where a section leaves the lot only with a street', () => {
    const spec = big()
    const layout = resolvePlanLayout(spec)
    const placement = spec.tiers[0].sections[0].placement
    expect(groundLimit(placement, layout, spec.field, { ...lot(400, 400) })).toBe(Infinity)
    const near = groundLimit(placement, layout, spec.field, { ...lot(300, 260), streets: ['north', 'south', 'east', 'west'] })
    expect(near).toBeGreaterThan(0)
    expect(near).toBeLessThan(200)
  })

  it('lifts the facade to the clearance where it hangs over a street', () => {
    const spec = big()
    const north = Math.ceil(siteNeeds({ ...spec, site: { ...lot(400, 400), streets: ['north'] } }).north) + 1
    const over = northAt(spec, north, ['north'])
    expect(facadeSkin(over, 1).every((section) => section.bottom === STREET_CLEARANCE)).toBe(true)
    expect(facadeSkin(spec, 1).every((section) => section.bottom < 1)).toBe(true)
  })

  it('keeps the streets in the link and checks them', () => {
    const spec = createDefaultSpec()
    const site = { ...lot(400, 300), streets: ['north' as const, 'west' as const] }
    const back = specFromLinkData(specToLinkData({ ...spec, site }))
    expect(back.ok && back.spec.site).toEqual(site)
    expect(stadiumSpecSchema.safeParse({ ...spec, site: { ...site, streets: ['north', 'north'] } }).success).toBe(false)
  })
})

describe('sunken stadium (phase 32, step 3)', () => {
  const sunk = (spec: StadiumSpec, depth: number, edge: 'wall' | 'slope', extra: Partial<NonNullable<StadiumSpec['site']>> = {}, fill: SunkenFill = 'lake'): StadiumSpec => ({
    ...spec,
    site: { ...startingSite(stadiumExtents(spec)), sunken: { depth, edge, fill }, ...extra },
  })

  it('keeps the street below the top of the stands, at most 30 m', () => {
    const spec = createLargeStadiumSpec()
    const top = Math.max(...resolveTiers(spec.tiers).map((tier) => tierTopHeight(tier)))
    const max = maxSunkenDepth(spec)
    expect(max).toBeLessThanOrEqual(SUNKEN_LIMITS.max)
    expect(max).toBeLessThanOrEqual(top - ENTRY_HEAD)
    expect(siteOverflow(sunk(spec, max, 'wall'))).toBe(0)
    const small = createDefaultSpec()
    const deep = sunk(small, maxSunkenDepth(small) + 2, 'wall')
    expect(siteOverflow(deep)).toBeGreaterThan(0)
    expect(checkSite(deep)[0].message).toContain('de rebaixo')
  })

  it('tells which row the street reaches', () => {
    const spec = createLargeStadiumSpec()
    const entry = streetEntry(sunk(spec, 12, 'wall'))
    expect(entry).not.toBeNull()
    const tier = resolveTiers(spec.tiers)[entry!.tier - 1]
    const columns = buildStandColumns(tier)
    expect(columns[entry!.row - 1].top).toBeGreaterThanOrEqual(12)
    expect(streetEntry(spec)).toBeNull()
    expect(checkSite(sunk(spec, 12, 'wall')).find((r) => r.id === 'site-sunken')?.message).toContain(`fileira ${entry!.row}`)
  })

  it('makes room in the lot for the slope', () => {
    const spec = createDefaultSpec()
    const ground = groundExtents(spec)
    const need = siteNeeds(sunk(spec, 9, 'slope'))
    expect(need.north).toBeGreaterThanOrEqual(ground.north + 9 * SLOPE_RUN - 1e-9)
    expect(pitEdgeRun({ sunken: { depth: 9, edge: 'wall', fill: 'lake' } })).toBe(RETAINING_WALL)
    // Earth or a hill leave no open pit at the edge of the lot (and old links without a fill are earth).
    expect(pitEdgeRun({ sunken: { depth: 9, edge: 'slope' } })).toBe(0)
    expect(siteNeeds(sunk(spec, 9, 'slope', {}, 'hill'))).toEqual(siteNeeds({ ...spec, site: startingSite(stadiumExtents(spec)) }))
  })

  it('counts the clearance over a street from the street', () => {
    const spec = createLargeStadiumSpec()
    const flat = groundExtents(spec)
    const deep = groundExtents(sunk(spec, 10, 'wall'))
    expect(deep.north).toBeGreaterThanOrEqual(flat.north)
  })

  it('builds the edge of the pit and a footbridge on each side to the wall', () => {
    const spec = sunk(createLargeStadiumSpec(), 12, 'slope')
    const edge = pitEdge(spec.site!)!
    expect(edge.positions.length).toBe(4 * 6 * 3)
    const ys = Array.from(edge.positions).filter((_, i) => i % 3 === 1)
    expect(Math.max(...ys)).toBe(12)
    expect(Math.min(...ys)).toBe(0)
    const bridges = footbridges(spec)
    expect(bridges.map((b) => b.side).sort()).toEqual(['east', 'north', 'south', 'west'])
    for (const bridge of bridges) {
      expect(bridge.y).toBe(12)
      expect(bridge.to).toBeLessThan(bridge.from)
    }
    expect(footbridges(createLargeStadiumSpec())).toEqual([])
  })

  it('is checked in the spec and goes through the link', () => {
    const spec = sunk(createDefaultSpec(), 7.5, 'wall')
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(sunk(createDefaultSpec(), 31, 'wall')).success).toBe(false)
    const back = specFromLinkData(specToLinkData(spec))
    expect(back.ok && back.spec.site?.sunken).toEqual({ depth: 7.5, edge: 'wall', fill: 'lake' })
    const old = { ...spec, site: { ...spec.site!, sunken: { depth: 7.5, edge: 'wall' as const } } }
    expect(stadiumSpecSchema.safeParse(old).success).toBe(true)
    expect(sunkenFill(old.site)).toBe('ground')
  })

  it('fills the ground up to the wall of the stadium, with doors at street level and no footbridges', () => {
    const spec = sunk(createLargeStadiumSpec(), 12, 'wall', {}, 'ground')
    const footprint = stadiumFootprint(spec)
    const e = lotEdges(spec.site!)
    for (const [x, z] of footprint) {
      expect(x).toBeLessThanOrEqual(e.north + 1e-6)
      expect(x).toBeGreaterThanOrEqual(-e.south - 1e-6)
      expect(Math.abs(z)).toBeLessThanOrEqual(e.east + 1e-6)
    }
    // The field is inside the hole, the corner of the lot outside it.
    expect(insideOutline(footprint, 0, 0)).toBe(true)
    expect(insideOutline(footprint, e.north - 1, e.east - 1)).toBe(false)
    expect(streetHole(spec)).toEqual(footprint)
    expect(footbridges(spec)).toEqual([])
    expect(pitEdge(spec.site!)).toBeNull()
    expect(lakeLevel(spec.site)).toBeNull()
    expect(streetDoors(spec).map((d) => d.side).sort()).toEqual(['east', 'north', 'south', 'west'])
    const faces = fillFaces(spec)!
    expect(faces.hill).toBeNull()
    const ys = Array.from(faces.wall.positions).filter((_, i) => i % 3 === 1)
    expect(Math.max(...ys)).toBe(12)
    expect(checkSite(spec).find((r) => r.id === 'site-sunken')?.message).toContain('aterro')
  })

  it('puts a hill against the wall, lower where the lot has no room, open at the doors', () => {
    const base = createLargeStadiumSpec()
    const spec = sunk(base, 10, 'wall', {}, 'hill')
    const wide = { ...spec, site: { ...spec.site!, length: spec.site!.length + 120, width: spec.site!.width + 120 } }
    const top = standsTop(base) - ENTRY_HEAD - 10
    const footprint = stadiumFootprint(wide)
    const heights = hillHeights(wide, footprint)
    expect(Math.max(...heights)).toBeCloseTo(top, 6)
    expect(Math.min(...heights)).toBeGreaterThanOrEqual(0)
    // At the doors (on the axes) the hill opens down to the street.
    const door = footprint.reduce((best, p, i) => (Math.abs(p[1]) < Math.abs(footprint[best][1]) && p[0] > 0 ? i : best), 0)
    expect(heights[door]).toBe(0)
    // A tight lot: the foot of the hill never passes the lot.
    const tight = hillHeights(spec, stadiumFootprint(spec))
    expect(Math.max(...tight)).toBeLessThanOrEqual(Math.max(...heights))
    const faces = fillFaces(spec)!
    const e = lotEdges(spec.site!)
    if (faces.hill) {
      const pos = faces.hill.positions
      for (let i = 0; i < pos.length; i += 3) {
        expect(pos[i]).toBeLessThanOrEqual(e.north + 1e-3)
        expect(pos[i + 2]).toBeLessThanOrEqual(e.east + 1e-3)
      }
    }
  })

  it('fills the lot with a lake under the street, crossed by footbridges', () => {
    const spec = sunk(createLargeStadiumSpec(), 12, 'wall')
    expect(lakeLevel(spec.site)).toBe(12 - LAKE_FREEBOARD)
    expect(lakeLevel({ ...spec.site!, sunken: { depth: 2, edge: 'wall', fill: 'lake' } })).toBe(1)
    expect(streetHole(spec)!.length).toBe(4)
    expect(footbridges(spec).length).toBe(4)
  })
})
