import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { stadiumSpecSchema } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

describe('createLargeStadiumSpec', () => {
  it('is a valid stadium', () => {
    expect(stadiumSpecSchema.safeParse(createLargeStadiumSpec()).success).toBe(true)
  })

  it('has around 60 thousand seats (performance target)', () => {
    const capacity = computeCapacity(createLargeStadiumSpec())
    expect(capacity).toBeGreaterThanOrEqual(60000)
    expect(capacity).toBeLessThan(80000)
  })
})
