// Phase 27, step 4: standing sectors (no seats, a rail in front of every row, capacity by area).
import { describe, expect, it } from 'vitest'
import { computePlaces, sectionPlaces } from './capacity'
import { checkFeasibility } from './feasibility'
import { legLength } from './sectionPlan'
import { legRow, rowPieces, sectionAisleRules } from './rowLayout'
import { sectionRowGaps } from './rowGaps'
import { MATRIX_SIZE, sectionSeatMatrices, sectionStandingRails } from './seatLayout'
import { STANDING_DENSITY, standingPeople, standingPerPlace } from './seating'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { createDefaultSpec, stadiumSpecSchema, type StadiumSpec } from './spec'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers, tierAt } from './tierLayout'
import { vomitoryBand } from './vomitoryGeometry'

/** The large stadium with the north side of the lower tier standing. */
function standingNorth(): StadiumSpec {
  const spec = createLargeStadiumSpec()
  return {
    ...spec,
    tiers: spec.tiers.map((t) =>
      t.level !== 0 ? t : { ...t, sections: t.sections.map((s) => (s.placement.kind === 'side' && s.placement.side === 'north' ? { ...s, seating: 'standing' as const } : s)) },
    ),
  }
}

const north = { kind: 'side', side: 'north' } as const

describe('standing sectors (phase 27, step 4)', () => {
  it('a place holds its share of the step at 4.7 people per m²', () => {
    expect(standingPerPlace(0.8)).toBeCloseTo(0.5 * 0.8 * STANDING_DENSITY, 12)
    expect(standingPeople(100, 0.8)).toBe(188)
  })

  it('the aisles stay where a seated sector has them', () => {
    const seated = createLargeStadiumSpec()
    const standing = standingNorth()
    const aisles = (spec: StadiumSpec) => {
      const layout = resolvePlanLayout(spec)
      const tier = tierAt(resolveTiers(spec.tiers)[0], north)
      const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'north')!
      const plan = sectionPlan(north, layout, spec.field)
      const rules = sectionAisleRules(tier, plan, section)
      const d = tier.setback + 0.5 * tier.rowDepth
      return rowPieces(plan, { ...section, gaps: sectionRowGaps(tier, north) }, d, rules, tier.aisleEvery, vomitoryBand(tier)).flatMap(
        (piece) => legRow(legLength(piece.leg), piece.seatWidth, tier.aisleEvery, piece.rule).aisles,
      )
    }
    expect(aisles(standing)).toEqual(aisles(seated))
  })

  it('capacity: people standing on the places a seated sector has; drawn seats + standing = capacity', () => {
    const seated = createLargeStadiumSpec()
    const spec = standingNorth()
    const layout = resolvePlanLayout(spec)
    const tier = tierAt(resolveTiers(spec.tiers)[0], north)
    const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'north')!
    const before = sectionPlaces(resolveTiers(seated.tiers)[0].sections.find((s) => s.id === section.id)!, tier, seated.field, layout)
    const after = sectionPlaces(section, tier, spec.field, layout)
    expect(after.seats).toBe(0)
    // Each row rounds down: within one person per row of the exact share.
    expect(after.standing).toBeLessThanOrEqual(Math.ceil(before.seats * standingPerPlace(tier.rowDepth)))
    expect(after.standing).toBeGreaterThan(before.seats * standingPerPlace(tier.rowDepth) - tier.rows)
    // Rails: one piece per place.
    expect(sectionStandingRails(north, tier, spec.field, layout, section).length / MATRIX_SIZE).toBe(before.seats)
    let drawn = 0
    for (const t of resolveTiers(spec.tiers)) {
      for (const s of t.sections) {
        if (isSectionBuilt(s, layout)) drawn += sectionSeatMatrices(s.placement, tierAt(t, s.placement), spec.field, layout, s).length / MATRIX_SIZE
      }
    }
    const places = computePlaces(spec)
    expect(drawn).toBe(places.seats)
    expect(places.standing).toBe(after.standing)
  })

  it('a standing sector steeper than 25° gets a warning; the count is an information', () => {
    const spec = standingNorth()
    const results = checkFeasibility(spec)
    expect(results.find((r) => r.id === 'standing-count')?.level).toBe('info')
    const steep: StadiumSpec = { ...spec, tiers: spec.tiers.map((t) => (t.level === 0 ? { ...t, rake: 'constant' as const, riserHeight: 0.5 } : t)) }
    const warning = checkFeasibility(steep).find((r) => r.id === 'standing-slope')
    expect(warning?.level).toBe('warning')
    expect(warning?.target?.placement).toEqual(north)
    expect(checkFeasibility(createLargeStadiumSpec()).some((r) => r.id.startsWith('standing'))).toBe(false)
  })

  it('valid in the schema and in the share link; old stadiums are the same', () => {
    const spec = standingNorth()
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
    const back = specFromLinkData(specToLinkData(spec))
    expect(back.ok && back.spec.tiers[0].sections.some((s) => s.seating === 'standing')).toBe(true)
    expect(computePlaces(createDefaultSpec()).standing).toBe(0)
  })
})
