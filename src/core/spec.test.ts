import { describe, expect, it } from 'vitest'
import { createDefaultSpec, stadiumSpecSchema } from './spec'

describe('stadiumSpecSchema', () => {
  it('accepts the default spec', () => {
    expect(stadiumSpecSchema.safeParse(createDefaultSpec()).success).toBe(true)
  })

  it('creates the default tier with 4 enabled sides and 4 disabled corners', () => {
    const sections = createDefaultSpec().tiers[0].sections
    const sides = sections.filter((s) => s.placement.kind === 'side')
    const corners = sections.filter((s) => s.placement.kind === 'corner')
    expect(sides).toHaveLength(4)
    expect(sides.every((s) => s.enabled)).toBe(true)
    expect(corners).toHaveLength(4)
    expect(corners.every((s) => !s.enabled)).toBe(true)
  })

  it('returns a new object every time (no shared state)', () => {
    const a = createDefaultSpec()
    const b = createDefaultSpec()
    a.tiers[0].rows = 3
    expect(b.tiers[0].rows).toBe(25)
  })

  it('rejects a spec with a wrong version', () => {
    const spec = { ...createDefaultSpec(), version: 99 }
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })

  it('rejects an invalid color', () => {
    const spec = createDefaultSpec()
    spec.meta.colors.primary = 'azul'
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })

  it('rejects a negative number of rows', () => {
    const spec = createDefaultSpec()
    spec.tiers[0].rows = -5
    expect(stadiumSpecSchema.safeParse(spec).success).toBe(false)
  })

  it('rejects data that is not a stadium at all', () => {
    expect(stadiumSpecSchema.safeParse({ hello: 'world' }).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(null).success).toBe(false)
  })
})

describe('tier levels', () => {
  const withLevels = (levels: number[]) => {
    const spec = createDefaultSpec()
    const base = spec.tiers[0]
    spec.tiers = levels.map((level, i) => ({ ...base, id: `t${i}`, level: level as 0 | 1 | 2 }))
    return spec
  }

  it('accepts levels 0, 1, 2 in any order', () => {
    expect(stadiumSpecSchema.safeParse(withLevels([0, 1, 2])).success).toBe(true)
    expect(stadiumSpecSchema.safeParse(withLevels([1, 0])).success).toBe(true)
  })

  it('accepts a stadium with no tiers', () => {
    expect(stadiumSpecSchema.safeParse(withLevels([])).success).toBe(true)
  })

  it('rejects repeated levels', () => {
    expect(stadiumSpecSchema.safeParse(withLevels([0, 0])).success).toBe(false)
  })

  it('rejects a gap between levels', () => {
    expect(stadiumSpecSchema.safeParse(withLevels([0, 2])).success).toBe(false)
    expect(stadiumSpecSchema.safeParse(withLevels([1])).success).toBe(false)
  })
})
