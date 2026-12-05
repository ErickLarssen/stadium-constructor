import { describe, expect, it } from 'vitest'
import { sectionCapacity } from './capacity'
import { allTrianglesFaceTheirNormals, meshBounds } from './meshTestUtils'
import { MATRIX_SIZE, sectionSeatGroups } from './seatLayout'
import { buildSeatModel, SEAT_MODELS } from './seatModels'
import { zoneSeatModel } from './seating'
import { resolvePlanLayout } from './sectionPlan'
import { createLargeStadiumSpec } from './testStadiums'
import { resolveTiers } from './tierLayout'

describe('seat models', () => {
  for (const model of SEAT_MODELS) {
    it(`${model}: faces point outward, fits its 0.50 m slot, sits on the step, faces the field`, () => {
      const mesh = buildSeatModel(model)
      expect(allTrianglesFaceTheirNormals(mesh)).toBe(true)
      const { min, max } = meshBounds(mesh)
      expect(max[0] - min[0]).toBeLessThanOrEqual(0.5) // never wider than its slot
      expect(min[1]).toBeCloseTo(0) // floor at y = 0
      // The backrest (every point above 0.7 m, higher than the armrests) is on the +Z side, away from the field.
      for (let i = 0; i < mesh.positions.length; i += 3) {
        if (mesh.positions[i + 1] > 0.7) expect(mesh.positions[i + 2]).toBeGreaterThan(0)
      }
      expect(max[2]).toBeGreaterThan(0)
    })
  }

  it('the high backrest is taller than the simple one; the armchair has the most triangles', () => {
    const height = (model: (typeof SEAT_MODELS)[number]) => meshBounds(buildSeatModel(model)).max[1]
    expect(height('highBack')).toBeGreaterThan(height('simple'))
    const triangles = (model: (typeof SEAT_MODELS)[number]) => buildSeatModel(model).positions.length / 9
    expect(triangles('simple')).toBe(20)
    expect(triangles('armchair')).toBe(50)
  })
})

describe('seat model per zone', () => {
  it('each sector type has its default; the section choice wins, except in the tribune', () => {
    expect(zoneSeatModel('popular', {})).toBe('simple')
    expect(zoneSeatModel('vip', { seating: 'vip' })).toBe('highBack')
    expect(zoneSeatModel('popular', { seatModel: 'armchair' })).toBe('armchair')
    expect(zoneSeatModel('tribune', { seatModel: 'simple' })).toBe('armchair')
  })

  it('a side with a tribune is drawn in two groups (one per model) that add up to its capacity', () => {
    const spec = createLargeStadiumSpec()
    const tier = resolveTiers(spec.tiers)[0]
    const section = { ...tier.sections.find((s) => s.placement.kind === 'side')!, tribune: { width: 20 } }
    const layout = resolvePlanLayout(spec)
    const groups = sectionSeatGroups(section.placement, tier, spec.field, layout, section)
    expect(groups.map((g) => g.model)).toEqual(['simple', 'armchair'])
    const seats = groups.reduce((sum, g) => sum + g.matrices.length / MATRIX_SIZE, 0)
    expect(seats).toBe(sectionCapacity(section, tier, spec.field, layout))
  })
})
