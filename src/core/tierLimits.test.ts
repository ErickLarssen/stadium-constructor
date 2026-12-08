import { describe, expect, it } from 'vitest'
import { createDefaultSpec, stadiumSpecSchema, type Tier } from './spec'
import {
  upperBaseHeightRange,
  upperSetbackChanges,
  upperSetbackRange,
  rakeChanges,
  C_VALUE_OPTIONS,
  stepRange,
  riserHeightChanges,
  topRiserRange,
  createLowerTier,
  createUpperTier,
  lowerSetbackRange,
  nextTierId,
  stepAngleDegrees,
  TIER_LIMITS,
} from './tierLimits'

/** Whether the zod schema accepts a spec whose lower (level 0) or upper (level 1) tier has these changes. */
function isValidWith(level: 0 | 1, changes: Partial<Tier>): boolean {
  const spec = createDefaultSpec()
  const lower = spec.tiers[0]
  if (level === 0) {
    spec.tiers = [{ ...lower, ...changes }]
  } else {
    spec.tiers = [lower, { ...createUpperTier(lower, 'tier-1'), ...changes }]
  }
  return stadiumSpecSchema.safeParse(spec).success
}

describe('TIER_LIMITS', () => {
  it('only allows values the schema accepts (the panel can never break the stadium)', () => {
    const checks: [0 | 1, keyof Tier, { min: number; max: number }][] = [
      [0, 'rows', TIER_LIMITS.rows],
      [0, 'riserHeight', TIER_LIMITS.riserHeight],
      [0, 'rowDepth', TIER_LIMITS.rowDepth],
      [0, 'aisleEvery', TIER_LIMITS.aisleEvery],
      [0, 'setback', TIER_LIMITS.lowerSetback],
      [0, 'baseHeight', TIER_LIMITS.lowerBaseHeight],
      [1, 'setback', TIER_LIMITS.upperSetback],
      [1, 'baseHeight', TIER_LIMITS.upperBaseHeight],
    ]
    for (const [level, field, range] of checks) {
      expect(isValidWith(level, { [field]: range.min })).toBe(true)
      expect(isValidWith(level, { [field]: range.max })).toBe(true)
    }
  })

  it('keeps the default stadium inside the limits', () => {
    const tier = createDefaultSpec().tiers[0]
    expect(tier.rows).toBeGreaterThanOrEqual(TIER_LIMITS.rows.min)
    expect(tier.riserHeight).toBeGreaterThanOrEqual(TIER_LIMITS.riserHeight.min)
    expect(tier.setback).toBeGreaterThanOrEqual(lowerSetbackRange(5).min)
  })
})

describe('lowerSetbackRange', () => {
  it('starts at the runoff strip', () => {
    expect(lowerSetbackRange(5).min).toBe(5)
    expect(lowerSetbackRange(5).max).toBe(TIER_LIMITS.lowerSetback.max)
  })
})

describe('stepAngleDegrees', () => {
  it('gives about 27° for 0.4 m risers on 0.8 m steps', () => {
    expect(stepAngleDegrees(0.4, 0.8)).toBeCloseTo(26.57, 1)
  })
})

describe('nextTierId', () => {
  it('returns the first free tier-N id', () => {
    expect(nextTierId([])).toBe('tier-0')
    expect(nextTierId([{ id: 'tier-0' }, { id: 'tier-1' }])).toBe('tier-2')
    expect(nextTierId([{ id: 'tier-1' }])).toBe('tier-0')
  })
})

describe('createLowerTier / createUpperTier', () => {
  it('creates a lower tier like the default one, with its own section ids', () => {
    const tier = createLowerTier('tier-5')
    expect(tier.level).toBe(0)
    expect(tier.rows).toBe(createDefaultSpec().tiers[0].rows)
    expect(tier.sections.every((s) => s.id.startsWith('tier-5-'))).toBe(true)
  })

  it('creates an upper tier one level up, touching the tier below, with the same sections on', () => {
    const below = createDefaultSpec().tiers[0]
    below.sections = below.sections.map((s) => (s.id === 'tier-0-ne' ? { ...s, enabled: true } : s))
    const upper = createUpperTier(below, 'tier-1')
    expect(upper.level).toBe(1)
    expect(upper.setback).toBe(0)
    const enabled = (t: Tier) => t.sections.filter((s) => s.enabled).map((s) => JSON.stringify(s.placement))
    expect(enabled(upper)).toEqual(enabled(below))
    expect(upper.sections.every((s) => s.id.startsWith('tier-1-'))).toBe(true)
  })
})

describe('rake helpers', () => {
  const tier = createDefaultSpec().tiers[0] // first step 0.40, constant

  it('the top step can never be lower than the first step', () => {
    expect(topRiserRange(0.45).min).toBe(0.45)
    expect(topRiserRange(0.45).max).toBe(TIER_LIMITS.topRiserHeight.max)
  })

  it('raising the first step pushes the top step up with it, and always sends both fields', () => {
    expect(riserHeightChanges({ topRiserHeight: 0.55 }, 0.6)).toEqual({ riserHeight: 0.6, topRiserHeight: 0.6 })
    expect(riserHeightChanges({ topRiserHeight: 0.55 }, 0.3)).toEqual({ riserHeight: 0.3, topRiserHeight: 0.55 })
  })

  it('going progressive makes the top step 12 cm taller so the change shows', () => {
    expect(rakeChanges(tier, 'progressive')).toEqual({ rake: 'progressive', topRiserHeight: 0.52 })
    expect(rakeChanges({ riserHeight: 0.4, topRiserHeight: 0.6 }, 'progressive').topRiserHeight).toBe(0.6)
    expect(rakeChanges({ riserHeight: 0.75, topRiserHeight: 0.75 }, 'progressive').topRiserHeight).toBe(0.8)
    expect(rakeChanges(tier, 'constant')).toEqual({ rake: 'constant' })
  })

  it('going to the C value rake starts at 90 mm, or keeps the C value chosen before', () => {
    expect(rakeChanges(tier, 'cvalue')).toEqual({ rake: 'cvalue', cValue: 90 })
    expect(rakeChanges({ ...tier, cValue: 120 }, 'cvalue')).toEqual({ rake: 'cvalue', cValue: 120 })
  })

  it('offers the C values of the norm, all accepted by the schema', () => {
    expect([...C_VALUE_OPTIONS]).toEqual([60, 90, 120])
    for (const cValue of C_VALUE_OPTIONS) expect(isValidWith(0, { rake: 'cvalue', cValue })).toBe(true)
    expect(isValidWith(0, { rake: 'cvalue', cValue: 59 })).toBe(false)
  })

  it('every result is a valid stadium', () => {
    const spec = createDefaultSpec()
    spec.tiers[0] = { ...spec.tiers[0], ...rakeChanges(spec.tiers[0], 'progressive') }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(true)
  })
})

describe('overhang limits', () => {
  it('the slider goes as far forward as the tier below allows, on a slider step', () => {
    expect(upperSetbackRange({ rows: 25, rowDepth: 0.8 }).min).toBe(-10)
    expect(upperSetbackRange({ rows: 9, rowDepth: 0.85 }).min).toBe(-3.5) // half of 7.65 m = 3.825 -> 3.5
  })

  it('with overhang the gap above the tier below starts at 4 m', () => {
    expect(upperBaseHeightRange(-2).min).toBe(4)
    expect(upperBaseHeightRange(0).min).toBe(TIER_LIMITS.upperBaseHeight.min)
  })

  it('going into overhang lifts a low gap to 4 m; both fields always sent (one undo step per drag)', () => {
    expect(upperSetbackChanges({ baseHeight: 2.5 }, -3)).toEqual({ setback: -3, baseHeight: 4 })
    expect(upperSetbackChanges({ baseHeight: 6 }, -3)).toEqual({ setback: -3, baseHeight: 6 })
    expect(upperSetbackChanges({ baseHeight: 2.5 }, 1)).toEqual({ setback: 1, baseHeight: 2.5 })
  })

  it('the schema refuses a negative setback on the lower tier', () => {
    expect(isValidWith(0, { setback: -1 })).toBe(false)
    expect(isValidWith(1, { setback: -10, baseHeight: 4 })).toBe(true)
  })
})

describe('stepRange', () => {
  it('is the same step twice in a constant rake', () => {
    const range = stepRange(createDefaultSpec().tiers[0])
    expect(range.low).toBeCloseTo(0.4)
    expect(range.high).toBeCloseTo(0.4)
    expect(range.lowAngle).toBeCloseTo(stepAngleDegrees(0.4, 0.8))
  })

  it('goes from the first to the last step in a C value rake (steps grow toward the back)', () => {
    const tier = { ...createDefaultSpec().tiers[0], rake: 'cvalue' as const, cValue: 90 }
    const range = stepRange(tier)
    expect(range.high).toBeGreaterThan(range.low)
    expect(range.highAngle).toBeGreaterThan(range.lowAngle)
  })
})
