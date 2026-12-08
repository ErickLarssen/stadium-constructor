import { describe, expect, it } from 'vitest'
import { createDefaultSpec, type Tier } from './spec'
import { createUpperTier, TIER_LIMITS } from './tierLimits'
import {
  cValueRisers,
  maxOverhang,
  MAX_STEP_RISER,
  OVERHANG_MIN_GAP,
  OVERHANG_THICKNESS,
  resolveTiers,
  rowRise,
  SEATED_EYE_HEIGHT,
  tierBackEdge,
  tierTopHeight,
} from './tierLayout'

const lower = createDefaultSpec().tiers[0] // setback 8, base 1, 25 rows of 0.8 x 0.4
const upper = (level: 1 | 2, changes: Partial<Tier> = {}): Tier => ({
  ...lower,
  id: `tier-${level}`,
  level,
  rows: 20,
  setback: 0,
  baseHeight: 2.5,
  ...changes,
})

describe('tierBackEdge / tierTopHeight', () => {
  it('finds where the default lower tier ends', () => {
    expect(tierBackEdge(lower)).toBeCloseTo(8 + 25 * 0.8) // 28 m
    expect(tierTopHeight(lower)).toBeCloseTo(1 + 24 * 0.4) // 10.6 m
  })
})

describe('resolveTiers', () => {
  it('keeps the lower tier exactly as it is (same object)', () => {
    const [resolved] = resolveTiers([lower])
    expect(resolved).toBe(lower)
  })

  it('starts a tier with setback 0 right behind the tier below, above the gap', () => {
    const [, middle] = resolveTiers([lower, upper(1)])
    expect(middle.setback).toBeCloseTo(28)
    expect(middle.baseHeight).toBeCloseTo(10.6 + 2.5)
  })

  it('adds the relative setback as a gap behind the tier below', () => {
    const [, middle] = resolveTiers([lower, upper(1, { setback: 3 })])
    expect(middle.setback).toBeCloseTo(31)
  })

  it('stacks three tiers, each on top of the previous one', () => {
    const [, middle, top] = resolveTiers([lower, upper(1), upper(2)])
    expect(top.setback).toBeCloseTo(tierBackEdge(middle))
    expect(top.baseHeight).toBeCloseTo(tierTopHeight(middle) + 2.5)
  })

  it('sorts by level, whatever the order in the spec', () => {
    const resolved = resolveTiers([upper(2), lower, upper(1)])
    expect(resolved.map((t) => t.level)).toEqual([0, 1, 2])
  })

  it('moves the upper tiers when the lower tier gets more rows', () => {
    const before = resolveTiers([lower, upper(1)])[1]
    const after = resolveTiers([{ ...lower, rows: 30 }, upper(1)])[1]
    expect(after.setback).toBeGreaterThan(before.setback)
    expect(after.baseHeight).toBeGreaterThan(before.baseHeight)
  })

  it('does not change the original tiers', () => {
    const middle = upper(1)
    resolveTiers([lower, middle])
    expect(middle.setback).toBe(0)
  })
})

describe('rowRise (rake)', () => {
  const constant = { rows: 25, riserHeight: 0.4, rake: 'constant' as const, topRiserHeight: 0.55, rowDepth: 0.8, setback: 6, baseHeight: 1 }
  const progressive = { ...constant, rake: 'progressive' as const }
  const stepAt = (tier: typeof constant | typeof progressive, row: number) => rowRise(tier, row) - rowRise(tier, row - 1)

  it('constant: every step rises the same (topRiserHeight is ignored)', () => {
    expect(rowRise(constant, 0)).toBe(0)
    expect(rowRise(constant, 24)).toBeCloseTo(9.6)
    expect(stepAt(constant, 24)).toBeCloseTo(0.4)
  })

  it('progressive: first step = riserHeight, last step = topRiserHeight', () => {
    expect(rowRise(progressive, 0)).toBe(0)
    expect(stepAt(progressive, 1)).toBeCloseTo(0.4)
    expect(stepAt(progressive, 24)).toBeCloseTo(0.55)
  })

  it('progressive: each step is a bit taller than the one below (steeper at the top)', () => {
    for (let row = 2; row < 25; row++) expect(stepAt(progressive, row)).toBeGreaterThan(stepAt(progressive, row - 1))
  })

  it('progressive: 25 rows from 0.40 to 0.55 m end 11.4 m up (instead of 9.6 m)', () => {
    expect(rowRise(progressive, 24)).toBeCloseTo(11.4)
    expect(tierTopHeight({ ...progressive, baseHeight: 1 })).toBeCloseTo(12.4)
  })

  it('progressive with 1 or 2 rows behaves like constant (no step to grow)', () => {
    expect(rowRise({ ...progressive, rows: 2 }, 1)).toBeCloseTo(0.4)
  })

  it('upper tiers sit on the real (taller) top of a progressive tier', () => {
    const spec = createDefaultSpec()
    const lower = { ...spec.tiers[0], rake: 'progressive' as const, topRiserHeight: 0.55 }
    const upper = { ...lower, id: 'tier-1', level: 1 as const, rake: 'constant' as const, baseHeight: 2.5, setback: 0 }
    const [, resolvedUpper] = resolveTiers([lower, upper])
    expect(resolvedUpper.baseHeight).toBeCloseTo(12.4 + 2.5)
  })
})

describe('resolveTiers with overhang', () => {
  const lower = createDefaultSpec().tiers[0] // 25 rows x 0.8 m = 20 m deep, back edge at 28 m, top at 10.6 m
  const upper = (changes: Partial<Tier>): Tier => ({ ...lower, id: 'tier-1', level: 1, baseHeight: 4, setback: 0, ...changes })

  it('a negative setback moves the tier forward, over the tier below, and marks where support starts', () => {
    const [, resolved] = resolveTiers([lower, upper({ setback: -6 })])
    expect(resolved.setback).toBeCloseTo(28 - 6)
    expect(resolved.supportFrom).toBeCloseTo(28)
  })

  it('without overhang there is no supportFrom (the whole tier stands on the ground)', () => {
    const [, resolved] = resolveTiers([lower, upper({ setback: 2 })])
    expect(resolved.supportFrom).toBeUndefined()
  })

  it('never overhangs more than 10 m or half the depth of the tier below', () => {
    expect(maxOverhang(lower)).toBe(10)
    expect(maxOverhang({ rows: 10, rowDepth: 0.8 })).toBeCloseTo(4)
    const small = { ...lower, rows: 10 } // 8 m deep, back edge at 16 m
    const [, resolved] = resolveTiers([small, upper({ setback: -10 })])
    expect(resolved.setback).toBeCloseTo(16 - 4)
  })

  it('keeps 3 m of free space above the tier below (4 m to the first row), even if the spec asks for less', () => {
    const [, resolved] = resolveTiers([lower, upper({ setback: -6, baseHeight: 1 })])
    expect(resolved.baseHeight).toBeCloseTo(tierTopHeight(lower) + OVERHANG_MIN_GAP)
    expect(OVERHANG_MIN_GAP - OVERHANG_THICKNESS).toBe(3)
  })
})

describe('C value rake (phase 24)', () => {
  // A usual lower tier: first row 6 m from the field line, 1 m above the grass.
  const base = { rows: 30, riserHeight: 0.4, topRiserHeight: 0.55, rowDepth: 0.8, setback: 6, baseHeight: 1 }
  const tierWith = (cValue: number) => ({ ...base, rake: 'cvalue' as const, cValue })

  /** Green Guide 12.3 backwards: the C value that row n+1 gets over row n, from the steps drawn. */
  function measuredC(tier: ReturnType<typeof tierWith>, row: number): number {
    const d = tier.setback + (row + 0.5) * tier.rowDepth
    const r = tier.baseHeight + rowRise(tier, row) + SEATED_EYE_HEIGHT
    const n = rowRise(tier, row + 1) - rowRise(tier, row)
    return (d * (n + r)) / (d + tier.rowDepth) - r
  }

  it.each([60, 90, 120])('every row gets exactly C = %i mm (the formula, backwards)', (c) => {
    const tier = tierWith(c)
    for (let row = 0; row < tier.rows - 1; row++) expect(measuredC(tier, row) * 1000).toBeCloseTo(c, 6)
  })

  it('steps grow toward the back (steeper at the top)', () => {
    const risers = cValueRisers(tierWith(90))
    expect(risers).toHaveLength(29)
    for (let i = 1; i < risers.length; i++) expect(risers[i]).toBeGreaterThan(risers[i - 1])
  })

  it('a better view (bigger C) makes a steeper stand', () => {
    expect(tierTopHeight(tierWith(120))).toBeGreaterThan(tierTopHeight(tierWith(90)))
    expect(tierTopHeight(tierWith(90))).toBeGreaterThan(tierTopHeight(tierWith(60)))
  })

  it('uses 90 mm when the tier has no cValue', () => {
    const { cValue: _, ...noC } = tierWith(90)
    expect(rowRise(noC, 29)).toBeCloseTo(rowRise(tierWith(90), 29))
  })

  it('never makes a step taller than MAX_STEP_RISER (a first row on the field line)', () => {
    const risers = cValueRisers({ ...tierWith(120), setback: 0, baseHeight: 0 })
    expect(Math.max(...risers)).toBeLessThanOrEqual(MAX_STEP_RISER)
    expect(risers[0]).toBe(MAX_STEP_RISER)
  })

  it('an upper tier uses its absolute position (farther and higher: gentler first steps)', () => {
    const spec = createDefaultSpec()
    const lower = spec.tiers[0]
    const upper = { ...createUpperTier(lower, 'tier-1'), rake: 'cvalue' as const, cValue: 90 }
    const [, resolved] = resolveTiers([lower, upper])
    const first = cValueRisers(resolved)[0]
    expect(first).toBeGreaterThan(0)
    expect(measuredC({ ...resolved, rake: 'cvalue', cValue: 90 } as ReturnType<typeof tierWith>, 0) * 1000).toBeCloseTo(90, 6)
  })

  it('MAX_STEP_RISER is the tallest step the panel allows', () => {
    expect(MAX_STEP_RISER).toBe(TIER_LIMITS.topRiserHeight.max)
  })
})
