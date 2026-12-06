import { describe, expect, it } from 'vitest'
import { CORNER_FLAG_HEIGHT, CORNER_FLAG_WIDTH, cornerFlags } from './cornerFlags'
import { createLargeStadiumSpec } from './testStadiums'

describe('corner flags', () => {
  it('one at each corner, at least 1.5 m high (IFAB Law 1)', () => {
    const field = createLargeStadiumSpec().field
    const flags = cornerFlags(field)
    expect(flags.length).toBe(4)
    expect(CORNER_FLAG_HEIGHT).toBeGreaterThanOrEqual(1.5)
    const corners = flags.map((f) => `${f.x},${f.z}`).sort()
    expect(corners).toEqual([`${-field.length / 2},${-field.width / 2}`, `${-field.length / 2},${field.width / 2}`, `${field.length / 2},${-field.width / 2}`, `${field.length / 2},${field.width / 2}`].sort())
  })

  it('the cloth points out of the field, never over the grass in play', () => {
    const field = createLargeStadiumSpec().field
    for (const flag of cornerFlags(field)) {
      expect(Math.hypot(flag.dx, flag.dz)).toBeCloseTo(1)
      const tipX = flag.x + flag.dx * CORNER_FLAG_WIDTH
      const tipZ = flag.z + flag.dz * CORNER_FLAG_WIDTH
      expect(Math.abs(tipX)).toBeGreaterThan(field.length / 2)
      expect(Math.abs(tipZ)).toBeGreaterThan(field.width / 2)
    }
  })
})
