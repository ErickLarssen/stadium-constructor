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
  farthestSeat,
  steepestRiser,
} from './feasibility'
import { createDefaultSpec, type StadiumSpec, type Tier } from './spec'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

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
