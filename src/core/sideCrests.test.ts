// Phase 27, step 6: the club crest painted on the grass beside the field.
import { describe, expect, it } from 'vitest'
import { RUNOFF_MARGIN, SIDE_OFFSET } from './adBoards'
import { benchPlaces, DEFAULT_BENCHES } from './benches'
import { LINE_WIDTH } from './constants'
import { GOAL_END_CREST_GAP, GOAL_END_CREST_MIN, GOAL_END_CREST_SIZE } from './crest'
import { SIDE_CREST_SPOT, sideCrests } from './sideCrests'
import { createDefaultSpec, stadiumSpecSchema, type StadiumSpec } from './spec'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'

function plain(runoff = 8): StadiumSpec {
  const spec = createDefaultSpec()
  return { ...spec, field: { ...spec.field, runoff } }
}

describe('crest beside the field (phase 27, step 6)', () => {
  it('two on each touchline, a quarter of the field from the middle, between the line and the boards', () => {
    const spec = plain()
    const crests = sideCrests(spec)
    expect(crests).toHaveLength(4)
    for (const crest of crests) {
      expect(Math.abs(crest.x)).toBeCloseTo(spec.field.length * SIDE_CREST_SPOT, 9)
      // The 3 m strip beside the field fits a crest a little smaller than the usual 2.5 m.
      expect(crest.size).toBeCloseTo(Math.min(GOAL_END_CREST_SIZE, SIDE_OFFSET - 2 * GOAL_END_CREST_GAP - LINE_WIDTH / 2), 9)
      const near = Math.abs(crest.z) - crest.size / 2 - spec.field.width / 2
      const far = Math.abs(crest.z) + crest.size / 2 - spec.field.width / 2
      expect(near).toBeGreaterThanOrEqual(LINE_WIDTH / 2 + GOAL_END_CREST_GAP - 1e-9)
      expect(far).toBeLessThanOrEqual(SIDE_OFFSET - GOAL_END_CREST_GAP + 1e-9)
      // The top points away from the field: +z on the east side, -z on the west.
      expect(Math.sign(crest.z)).toBe(crest.side)
    }
  })

  it('smaller in a narrow strip, none when too narrow', () => {
    const narrow = sideCrests(plain(RUNOFF_MARGIN + 2.2))
    expect(narrow.length).toBe(4)
    expect(narrow[0].size).toBeLessThan(sideCrests(plain())[0].size)
    expect(narrow[0].size).toBeGreaterThanOrEqual(GOAL_END_CREST_MIN)
    expect(sideCrests(plain(RUNOFF_MARGIN + 1.5))).toEqual([])
  })

  it('never in the technical area of the benches (west), and none with the athletics track', () => {
    const base = plain()
    const withBenches: StadiumSpec = { ...base, benches: { ...DEFAULT_BENCHES, distance: base.field.length * SIDE_CREST_SPOT - 5 } }
    const areas = benchPlaces(withBenches).map((p) => p.area)
    const crests = sideCrests(withBenches)
    const west = crests.filter((c) => c.side === -1)
    expect(west.length).toBeLessThan(2)
    for (const crest of west) {
      for (const area of areas) expect(crest.x + crest.size / 2 <= area.xMin || crest.x - crest.size / 2 >= area.xMax).toBe(true)
    }
    expect(crests.filter((c) => c.side === 1)).toHaveLength(2)
    const track: StadiumSpec = { ...base, layout: { ...base.layout, shape: 'oval', track: { ...base.layout.track, enabled: true } } }
    expect(sideCrests(track)).toEqual([])
  })

  it('schema and share link; old stadiums have none', () => {
    const spec = plain()
    const withCrest = { ...spec, crest: { shape: 'shield' as const, pattern: 'plain' as const, initials: 'CR', symbol: 'none' as const, sides: true } }
    expect(stadiumSpecSchema.safeParse(withCrest).success).toBe(true)
    const back = specFromLinkData(specToLinkData(withCrest))
    expect(back.ok && back.spec.crest?.sides).toBe(true)
    expect(createDefaultSpec().crest?.sides).toBeUndefined()
  })
})
