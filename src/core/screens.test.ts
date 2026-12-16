import { describe, expect, it } from 'vitest'
import { allTrianglesFaceTheirNormals } from './meshTestUtils'
import { CASE_DEPTH, farTarget, sectionEyes, sightlineAt, CENTER_CLEARANCE, RING_HEIGHT, ringLayout, centerScreenBlocker, clubAbbreviation, formatClock, HEADROOM, MIN_SCREEN_HEIGHT, screenDimensions, screenLayout, screenPage, SCREEN_ROTATE_SECONDS } from './screens'
import { createDefaultSpec, stadiumSpecSchema, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'
import { pointAtFraction } from './meshBuilder'
import { resolvePlanLayout, sectionPlan } from './sectionPlan'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierAt } from './tierLayout'

const withScreens = (spec: StadiumSpec): StadiumSpec => ({ ...spec, screens: { positions: ['ends'], size: 'medium', content: 'rotate' } })

describe('screens behind the goals', () => {
  it('none without the block', () => {
    expect(screenLayout(createDefaultSpec()).slots).toHaveLength(0)
  })

  it('one per end, past the goal lines, facing the field, 16:9', () => {
    const spec = withScreens(createLargeStadiumSpec())
    spec.roof = { ...spec.roof, coverage: 'none' }
    const { slots, steel } = screenLayout(spec)
    expect(slots).toHaveLength(2)
    expect(steel.length).toBeGreaterThan(0)
    for (const slot of slots) {
      expect(Math.abs(slot.x)).toBeGreaterThan(spec.field.length / 2)
      // A plane facing +Z turned by rotationY faces (sin, cos): toward the center.
      const facing = Math.sin(slot.rotationY) * -slot.x + Math.cos(slot.rotationY) * -slot.z
      expect(facing).toBeGreaterThan(0)
      expect(slot.width / slot.height).toBeCloseTo(16 / 9)
      expect(slot.mount).toBe('stand')
      expect(slot.y - slot.height / 2).toBeGreaterThan(0)
    }
  })

  it('under a roof: hung below it with headroom over the seats, maybe smaller', () => {
    const spec = withScreens(createLargeStadiumSpec())
    spec.roof = { ...spec.roof, coverage: 'full' }
    const { slots, missing } = screenLayout(spec)
    expect(slots.length + missing).toBe(2)
    for (const slot of slots) {
      expect(slot.mount).toBe('roof')
      expect(slot.height).toBeGreaterThanOrEqual(MIN_SCREEN_HEIGHT)
      expect(slot.height).toBeLessThanOrEqual(screenDimensions('medium').height + 1e-9)
      expect(slot.y - slot.height / 2).toBeGreaterThan(HEADROOM)
    }
  })

  it('no stand behind a goal: on the ground', () => {
    const spec = withScreens(createDefaultSpec())
    spec.tiers = spec.tiers.map((tier) => ({ ...tier, sections: tier.sections.map((s) => ({ ...s, enabled: false })) }))
    const { slots } = screenLayout(spec)
    expect(slots).toHaveLength(2)
    for (const slot of slots) expect(slot.mount).toBe('ground')
  })

  it('schema', () => {
    expect(stadiumSpecSchema.safeParse(withScreens(createDefaultSpec())).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...createDefaultSpec(), screens: { positions: [], size: 'medium', content: 'score' } }).success).toBe(false)
  })
})

describe('screens in the corners', () => {
  for (const shape of ['rounded', 'oval', 'square', 'rectangular'] as const) {
    it(`${shape}: one per corner, in its quarter, facing the center`, () => {
      const spec: StadiumSpec = { ...createLargeStadiumSpec(), screens: { positions: ['corners'], size: 'medium', content: 'score' } }
      spec.layout = { ...spec.layout, shape }
      spec.roof = { ...spec.roof, coverage: 'none' }
      const { slots } = screenLayout(spec)
      expect(slots).toHaveLength(4)
      expect(new Set(slots.map((s) => `${Math.sign(s.x)}${Math.sign(s.z)}`)).size).toBe(4)
      for (const slot of slots) {
        expect(Math.abs(slot.x)).toBeGreaterThan(spec.field.length / 2)
        expect(Math.abs(slot.z)).toBeGreaterThan(spec.field.width / 2)
        const facing = Math.sin(slot.rotationY) * -slot.x + Math.cos(slot.rotationY) * -slot.z
        expect(facing).toBeCloseTo(Math.hypot(slot.x, slot.z))
        // Rectangular: no corner stands, so a ground frame in the empty corner.
        expect(slot.mount).toBe(shape === 'rectangular' ? 'ground' : 'stand')
      }
    })
  }

  it('ends and corners together: six screens', () => {
    const spec: StadiumSpec = { ...createLargeStadiumSpec(), screens: { positions: ['ends', 'corners'], size: 'small', content: 'name' } }
    spec.roof = { ...spec.roof, coverage: 'none' }
    expect(screenLayout(spec).slots).toHaveLength(6)
  })
})

describe('center screen', () => {
  const centered = (coverage: 'none' | 'full'): StadiumSpec => {
    const spec: StadiumSpec = { ...createLargeStadiumSpec(), screens: { positions: ['center'], size: 'large', content: 'score' } }
    spec.roof = { ...spec.roof, coverage }
    delete spec.roof.retractable
    return spec
  }

  it('four faces over the middle, facing out, with room under them and cables', () => {
    const spec = centered('full')
    expect(centerScreenBlocker(spec)).toBeNull()
    const { slots, steel, missing } = screenLayout(spec)
    expect(missing).toBe(0)
    expect(slots).toHaveLength(4)
    for (const slot of slots) {
      expect(slot.mount).toBe('center')
      // Faces outward: away from the center.
      expect(Math.sin(slot.rotationY) * slot.x + Math.cos(slot.rotationY) * slot.z).toBeGreaterThan(0)
      expect(slot.y - slot.height / 2).toBeGreaterThanOrEqual(CENTER_CLEARANCE - 1e-9)
    }
    // Box + 8 cables.
    expect(steel.length / 16).toBe(9)
  })

  it('not without a roof on every side, nor with a retractable roof', () => {
    const open = centered('none')
    expect(centerScreenBlocker(open)).toBe('roof')
    expect(screenLayout(open)).toMatchObject({ slots: [], missing: 1 })
    const retractable = centered('full')
    retractable.roof = { ...retractable.roof, retractable: { closed: false } }
    expect(centerScreenBlocker(retractable)).toBe('retractable')
  })
})

describe('LED ring', () => {
  const ringed = (coverage: 'none' | 'full'): StadiumSpec => {
    const spec: StadiumSpec = { ...createLargeStadiumSpec(), screens: { positions: ['ring'], size: 'medium', content: 'name' } }
    spec.roof = { ...spec.roof, coverage }
    return spec
  }

  it('none unless chosen; not a screen', () => {
    expect(ringLayout(createLargeStadiumSpec()).panels).toHaveLength(0)
    expect(screenLayout(ringed('full')).slots).toHaveLength(0)
  })

  for (const coverage of ['none', 'full'] as const) {
    it(`roof ${coverage}: all around the stadium, facing the field, RING_HEIGHT tall, with a back`, () => {
      const { panels, backs } = ringLayout(ringed(coverage))
      expect(panels.length).toBeGreaterThan(20)
      const quarters = new Set<string>()
      for (const panel of panels) {
        const p = panel.positions
        let ymin = Infinity
        let ymax = -Infinity
        for (let i = 0; i < p.length; i += 3) {
          ymin = Math.min(ymin, p[i + 1])
          ymax = Math.max(ymax, p[i + 1])
          quarters.add(`${Math.sign(Math.round(p[i]))}${Math.sign(Math.round(p[i + 2]))}`)
          // Faces the field: its normal points back toward the middle.
          expect(panel.normals[i] * -p[i] + panel.normals[i + 2] * -p[i + 2]).toBeGreaterThan(0)
        }
        expect(ymax - ymin).toBeCloseTo(RING_HEIGHT)
      }
      expect(quarters.size).toBeGreaterThanOrEqual(4)
      expect(allTrianglesFaceTheirNormals(backs)).toBe(true)
      expect(backs.positions.length).toBe(panels.reduce((sum, panel) => sum + panel.positions.length, 0))
    })
  }
})

describe('picture', () => {
  it('club abbreviation', () => {
    expect(clubAbbreviation('Esporte Clube Exemplo')).toBe('ECE')
    expect(clubAbbreviation('Clube de Regatas do Litoral')).toBe('CRL')
    expect(clubAbbreviation('Aurora')).toBe('AUR')
    expect(clubAbbreviation('  ')).toBe('CASA')
  })

  it('clock and pages', () => {
    expect(formatClock(0)).toBe('00:00')
    expect(formatClock(61.7)).toBe('01:01')
    expect(formatClock(90 * 60 + 5)).toBe('00:05')
    expect(screenPage('name', 100)).toBe('name')
    expect(screenPage('rotate', 0)).toBe('score')
    expect(screenPage('rotate', SCREEN_ROTATE_SECONDS)).toBe('name')
    expect(screenPage('rotate', 2 * SCREEN_ROTATE_SECONDS)).toBe('crest')
  })
})

describe('screens that hide the field from nobody (2026-12-15)', () => {
  it('a line of sight goes from each eye behind to the far end of the field', () => {
    const eyes: [number, number][] = [
      [10, 5],
      [20, 10],
    ]
    // At d = 0 (the field line), the line from (20, 10) to (-100, 0): 10 * 100 / 120.
    expect(sightlineAt(eyes, 0, 100)).toBeCloseTo(1000 / 120, 9)
    expect(sightlineAt(eyes, 15, 100)).toBeCloseTo((10 * 115) / 120, 9)
    expect(sightlineAt(eyes, 25, 100)).toBe(Number.NEGATIVE_INFINITY)
    expect(farTarget({ kind: 'side', side: 'north' }, { length: 105, width: 68 })).toBe(105)
    expect(farTarget({ kind: 'side', side: 'east' }, { length: 105, width: 68 })).toBe(68)
  })

  it('keeps the bottom of every screen behind a goal above the lines of sight of the rows behind it', () => {
    const specs = [createLargeStadiumSpec(), ...STADIUM_TEMPLATES.map((t) => createFromTemplate(t.id))]
    const placement = { kind: 'side', side: 'north' } as const
    for (const base of specs) {
      const spec: StadiumSpec = { ...base, screens: { positions: ['ends'], size: 'large', content: 'score' } }
      const slot = screenLayout(spec).slots.find((s) => s.x > 0)
      if (!slot) continue
      // Where along the middle of the north section the screen is (its plan may be curved).
      const plan = sectionPlan(placement, resolvePlanLayout(spec), spec.field)
      const transform = sectionTransform(placement, spec.field)
      let best = { d: 0, gap: Infinity }
      for (let d = 0; d < 120; d += 0.05) {
        const [px, pz] = pointAtFraction(plan.path(d), 0.5).point
        const [x, , z] = applyTransform(transform, [px, 0, pz])
        const gap = Math.hypot(x - slot.x, z - slot.z)
        if (gap < best.gap) best = { d, gap }
      }
      const eyes = sectionEyes(resolveTiers(spec.tiers).map((tier) => tierAt(tier, placement)))
      const sight = sightlineAt(eyes, best.d + CASE_DEPTH, farTarget(placement, spec.field))
      expect(slot.y - slot.height / 2).toBeGreaterThanOrEqual(sight - 0.05)
    }
  })
})
