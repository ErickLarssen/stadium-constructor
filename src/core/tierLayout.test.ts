import { describe, expect, it } from 'vitest'
import { createDefaultSpec, type Tier } from './spec'
import { resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'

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
