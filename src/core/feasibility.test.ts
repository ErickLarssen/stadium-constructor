import { describe, expect, it } from 'vitest'
import {
  checkAisles,
  checkFeasibility,
  checkRowDepth,
  checkRunoff,
  checkSlope,
  checkViewingDistance,
  FEASIBILITY,
  feasibilityKey,
  feasibilityLight,
  normBreaks,
  rowDepthRange,
  aisleEveryRange,
  capacityCategory,
  FIGURES,
  pitchCategoryLimit,
  stadiumFigures,
  tierExitMinutes,
  turnstilesNeeded,
  farthestSeat,
  steepestRiser,
} from './feasibility'
import { createDefaultSpec, type StadiumSpec, type Tier } from './spec'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { createLargeStadiumSpec } from './testStadiums'
import { TIER_LIMITS } from './tierLimits'
import { resolveTiers, rowRise } from './tierLayout'

function tierWith(changes: Partial<Tier>): Tier {
  return { ...createDefaultSpec().tiers[0], ...changes }
}

function specWithTier(changes: Partial<Tier>): StadiumSpec {
  const spec = createDefaultSpec()
  return { ...spec, tiers: [{ ...spec.tiers[0], ...changes }] }
}

describe('steepestRiser', () => {
  it('is the riser itself in a constant rake', () => {
    expect(steepestRiser(tierWith({ rake: 'constant', riserHeight: 0.4, topRiserHeight: 0.6 }))).toBeCloseTo(0.4)
  })

  it('is the top riser in a progressive rake', () => {
    expect(steepestRiser(tierWith({ rows: 20, rake: 'progressive', riserHeight: 0.4, topRiserHeight: 0.6 }))).toBeCloseTo(0.6)
  })
})

describe('checkSlope', () => {
  it('accepts a usual stand (0.4 m up per 0.8 m deep, ~27°)', () => {
    expect(checkSlope([tierWith({ riserHeight: 0.4, rowDepth: 0.8, rake: 'constant' })])).toEqual([])
  })

  it('warns above 34°, as a secondary number (never locked)', () => {
    const [result] = checkSlope([tierWith({ id: 't', riserHeight: 0.7, rowDepth: 0.8, rake: 'constant' })])
    expect(result).toMatchObject({ id: 'slope', level: 'warning', norm: false, target: { tierId: 't' } })
    expect(result.message).toContain('41°')
  })

  it('looks at the top step of a progressive rake', () => {
    const tier = tierWith({ rows: 20, rake: 'progressive', riserHeight: 0.4, topRiserHeight: 0.7, rowDepth: 0.8 })
    expect(checkSlope([tier])).toHaveLength(1)
  })
})

describe('checkRowDepth', () => {
  it('accepts exactly 0.80 m', () => {
    expect(checkRowDepth([tierWith({ rowDepth: FEASIBILITY.minRowDepth })])).toEqual([])
  })

  it('warns below 0.80 m, as a norm', () => {
    const [result] = checkRowDepth([tierWith({ id: 't', rowDepth: 0.75 })])
    expect(result).toMatchObject({ id: 'row-depth', level: 'warning', norm: true, source: 'FIFA 5.2', target: { tierId: 't' } })
    expect(result.message).toContain('0,75 m')
  })
})

describe('checkAisles', () => {
  it('accepts up to 28 seats between aisles', () => {
    expect(checkAisles([tierWith({ aisleEvery: 28 })])).toEqual([])
  })

  it('warns above 28, as a norm', () => {
    expect(checkAisles([tierWith({ id: 't', aisleEvery: 29 })])).toMatchObject([
      { id: 'aisles', level: 'warning', norm: true, target: { tierId: 't' } },
    ])
  })
})

describe('farthestSeat', () => {
  it('is farther than the field diagonal and at the far end of a side', () => {
    const spec = createDefaultSpec()
    const [tier] = resolveTiers(spec.tiers)
    const far = farthestSeat(tier, spec)
    expect(far).not.toBeNull()
    expect(far!.distance).toBeGreaterThan(Math.hypot(spec.field.length, spec.field.width))
  })

  it('is null when no section is built', () => {
    const spec = createDefaultSpec()
    const tier = { ...spec.tiers[0], sections: spec.tiers[0].sections.map((s) => ({ ...s, enabled: false })) }
    expect(farthestSeat(tier, { ...spec, tiers: [tier] })).toBeNull()
  })
})

describe('checkViewingDistance', () => {
  it('says nothing for the default stadium', () => {
    expect(checkViewingDistance(createDefaultSpec())).toEqual([])
  })

  it('informs between 150 and 190 m', () => {
    // Last row ~30 m behind the field line: ~155 m from the far corner.
    const results = checkViewingDistance(specWithTier({ setback: 22 }))
    expect(results).toMatchObject([{ id: 'viewing-distance', level: 'info', norm: true }])
    expect(results[0].target?.placement).toBeDefined()
  })

  it('warns beyond 190 m', () => {
    expect(checkViewingDistance(specWithTier({ setback: 60 }))).toMatchObject([
      { id: 'viewing-distance', level: 'warning', source: 'FIFA 2.3' },
    ])
  })
})

describe('checkRunoff', () => {
  it('accepts 2 m', () => {
    expect(checkRunoff({ ...createDefaultSpec().field, runoff: 2 })).toEqual([])
  })

  it('warns below 2 m, without a target (it is the field)', () => {
    const [result] = checkRunoff({ ...createDefaultSpec().field, runoff: 1 })
    expect(result).toMatchObject({ id: 'runoff', level: 'warning', norm: true })
    expect(result.target).toBeUndefined()
  })
})

describe('checkFeasibility', () => {
  it('finds nothing in the default stadium', () => {
    expect(checkFeasibility(createDefaultSpec())).toEqual([])
  })

  it('puts warnings before information', () => {
    const spec = specWithTier({ setback: 22, rowDepth: 0.75 })
    const levels = checkFeasibility(spec).map((r) => r.level)
    expect(levels).toEqual([...levels].sort((a, b) => (a === b ? 0 : a === 'warning' ? -1 : 1)))
    expect(levels).toContain('info')
    expect(levels).toContain('warning')
  })

  it.each(STADIUM_TEMPLATES.map((t) => t.id))('never blocks the template %s', (id) => {
    expect(checkFeasibility(createFromTemplate(id)).filter((r) => r.level === 'block')).toEqual([])
  })

  it('never blocks the large test stadium', () => {
    expect(checkFeasibility(createLargeStadiumSpec()).filter((r) => r.level === 'block')).toEqual([])
  })
})

describe('feasibilityLight', () => {
  it('is green with nothing or only information', () => {
    expect(feasibilityLight([])).toBe('green')
    expect(feasibilityLight([{ level: 'info' }])).toBe('green')
  })

  it('is yellow with a warning', () => {
    expect(feasibilityLight([{ level: 'info' }, { level: 'warning' }])).toBe('yellow')
  })

  it('is red with a block', () => {
    expect(feasibilityLight([{ level: 'warning' }, { level: 'block' }])).toBe('red')
  })
})

describe('feasibilityKey', () => {
  it('tells apart the same rule in different tiers and sections', () => {
    const keys = new Set([
      feasibilityKey({ id: 'slope', target: { tierId: 'a' } }),
      feasibilityKey({ id: 'slope', target: { tierId: 'b' } }),
      feasibilityKey({ id: 'slope', target: { tierId: 'a', placement: { kind: 'corner', corner: 'ne' } } }),
      feasibilityKey({ id: 'runoff' }),
    ])
    expect(keys.size).toBe(4)
  })
})

describe('normBreaks', () => {
  const base = createDefaultSpec()
  const shallow = specWithTier({ rowDepth: 0.75 })

  it('finds a norm warning the change creates', () => {
    expect(normBreaks(checkFeasibility(base), checkFeasibility(shallow))).toMatchObject([{ id: 'row-depth' }])
  })

  it('finds a norm warning the change makes worse', () => {
    const worse = specWithTier({ rowDepth: 0.7 })
    expect(normBreaks(checkFeasibility(shallow), checkFeasibility(worse))).toMatchObject([{ id: 'row-depth' }])
  })

  it('allows an old warning that stays the same or gets better', () => {
    const better = specWithTier({ rowDepth: 0.78 })
    expect(normBreaks(checkFeasibility(shallow), checkFeasibility(shallow))).toEqual([])
    expect(normBreaks(checkFeasibility(shallow), checkFeasibility(better))).toEqual([])
  })

  it('never locks a secondary number (slope)', () => {
    const steep = specWithTier({ riserHeight: 0.7, rowDepth: 0.8, rake: 'constant' })
    expect(checkFeasibility(steep).some((r) => r.id === 'slope')).toBe(true)
    expect(normBreaks(checkFeasibility(base), checkFeasibility(steep))).toEqual([])
  })

  it('never locks information (viewing distance between 150 and 190 m)', () => {
    expect(normBreaks(checkFeasibility(base), checkFeasibility(specWithTier({ setback: 22 })))).toEqual([])
  })

  it('locks viewing distance beyond 190 m', () => {
    expect(normBreaks(checkFeasibility(base), checkFeasibility(specWithTier({ setback: 60 })))).toMatchObject([
      { id: 'viewing-distance' },
    ])
  })
})

describe('slider ranges with "Seguir normas"', () => {
  it('are the usual ranges when the switch is off', () => {
    expect(rowDepthRange(0.75, false)).toEqual(TIER_LIMITS.rowDepth)
    expect(aisleEveryRange(35, false)).toEqual(TIER_LIMITS.aisleEvery)
  })

  it('stop at the norm when the switch is on', () => {
    expect(rowDepthRange(0.9, true).min).toBeCloseTo(FEASIBILITY.minRowDepth)
    expect(aisleEveryRange(20, true).max).toBe(FEASIBILITY.maxSeatsBetweenAisles)
  })

  it('start at the current value of a stadium already outside the norm', () => {
    expect(rowDepthRange(0.75, true).min).toBeCloseTo(0.75)
    expect(aisleEveryRange(35, true).max).toBe(35)
  })
})

describe('tierExitMinutes', () => {
  it('is aisleEvery × rows ÷ (1 m aisle × 66 people/m/min)', () => {
    // 20 seats × 25 rows = 500 people per aisle -> 500 / 66 ≈ 7.6 min (the default stadium).
    expect(tierExitMinutes({ rows: 25, aisleEvery: 20 })).toBeCloseTo(500 / 66)
  })

  it('halves the rows an aisle serves when the tier has vomitories', () => {
    expect(tierExitMinutes({ rows: 25, aisleEvery: 20, vomitories: true })).toBeCloseTo((20 * 13) / 66)
  })
})

describe('turnstilesNeeded', () => {
  it('lets everybody in within 60 min at 660 people per turnstile', () => {
    expect(turnstilesNeeded(60_000)).toBe(91)
    expect(turnstilesNeeded(660)).toBe(1)
    expect(turnstilesNeeded(661)).toBe(2)
    expect(turnstilesNeeded(0)).toBe(0)
  })
})

describe('UEFA category', () => {
  it('follows the minimum seated capacity of each category', () => {
    expect(capacityCategory(199)).toBe(0)
    expect(capacityCategory(200)).toBe(1)
    expect(capacityCategory(1500)).toBe(2)
    expect(capacityCategory(4500)).toBe(3)
    expect(capacityCategory(8000)).toBe(4)
  })

  it('needs a 105 × 68 field above category 1', () => {
    expect(pitchCategoryLimit({ length: 105, width: 68 })).toBe(4)
    expect(pitchCategoryLimit({ length: 100, width: 64 })).toBe(1)
    expect(pitchCategoryLimit({ length: 90, width: 60 })).toBe(0)
  })
})

describe('stadiumFigures', () => {
  it('gives the figures of the default stadium', () => {
    const figures = stadiumFigures(createDefaultSpec())
    expect(figures.exitMinutes).toBeCloseTo(500 / 66)
    expect(figures.exitTierId).toBe('tier-0')
    expect(figures.turnstiles).toBe(Math.ceil(15800 / FIGURES.turnstilePerHour))
    expect(figures).toMatchObject({ uefaCategory: 4, categoryLimitedByField: false })
  })

  it('says when the field holds the category back', () => {
    const spec = createDefaultSpec()
    const figures = stadiumFigures({ ...spec, field: { ...spec.field, length: 100, width: 64 } })
    expect(figures).toMatchObject({ uefaCategory: 1, categoryLimitedByField: true })
  })

  it('has no exit time when no stand is built', () => {
    const spec = createDefaultSpec()
    const tiers = spec.tiers.map((t) => ({ ...t, sections: t.sections.map((s) => ({ ...s, enabled: false })) }))
    expect(stadiumFigures({ ...spec, tiers }, 0)).toMatchObject({ exitMinutes: null, turnstiles: 0, uefaCategory: 0 })
  })

  it.each(STADIUM_TEMPLATES.map((t) => t.id))('works for the template %s (category 4)', (id) => {
    const figures = stadiumFigures(createFromTemplate(id))
    expect(figures.uefaCategory).toBe(4)
    expect(figures.exitMinutes).toBeGreaterThan(0)
  })
})

describe('slope with the C value rake (phase 24)', () => {
  it('looks at every step of the resolved tier, so a C value stand is checked where it really is', () => {
    const spec = specWithTier({ rake: 'cvalue', cValue: 120, rows: 60 })
    const [tier] = resolveTiers(spec.tiers)
    const risers = Array.from({ length: 59 }, (_, row) => rowRise(tier, row + 1) - rowRise(tier, row))
    expect(steepestRiser(tier)).toBeCloseTo(Math.max(...risers))
    expect(steepestRiser(tier)).toBeGreaterThan(risers[0])
  })
})
