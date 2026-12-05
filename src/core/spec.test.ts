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
    const spec = { ...createDefaultSpec(), version: 2 }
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
