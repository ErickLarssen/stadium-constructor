import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { computeCapacity } from '../core/capacity'
import { MERGE_WINDOW_MS } from '../core/history'
import { createDefaultSpec, stadiumSpecSchema } from '../core/spec'
import { MAX_NAME_LENGTH, useStadiumStore } from './useStadiumStore'
import { createFromTemplate } from '../core/templates'
import { createLargeStadiumSpec } from '../core/testStadiums'
import { useFeasibilityStore } from './useFeasibilityStore'
import { useNoticeStore } from './useNoticeStore'
import { maxSunkenDepth, siteNeeds, stadiumExtents } from '../core/site'

const store = () => useStadiumStore.getState()
const capacity = () => computeCapacity(store().spec)

// A fake clock, so we decide whether two changes are "quick" (merged) or not.
let now = 0
const tick = (ms = MERGE_WINDOW_MS + 1) => {
  now += ms
}

describe('useStadiumStore', () => {
  beforeEach(() => {
    now = 1_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createDefaultSpec())
  })
  afterEach(() => vi.restoreAllMocks())

  it('starts with the default stadium', () => {
    expect(capacity()).toBe(15800)
  })

  it('updateTier changes one tier without touching the old spec object', () => {
    const before = store().spec
    store().updateTier('tier-0', { rows: 30 })
    expect(store().spec.tiers[0].rows).toBe(30)
    expect(before.tiers[0].rows).toBe(25)
    expect(capacity()).toBe(30 * (2 * 192 + 2 * 124))
  })

  it('setSectionEnabled turns a side off', () => {
    store().setSectionEnabled('tier-0', 'tier-0-north', false)
    expect(capacity()).toBe(15800 - 25 * 124)
  })

  it('resetSpec brings back the default stadium, and can be undone', () => {
    store().updateTier('tier-0', { rows: 5 })
    tick()
    store().resetSpec()
    expect(capacity()).toBe(15800)
    store().undo()
    expect(store().spec.tiers[0].rows).toBe(5)
  })

  describe('add / remove tiers', () => {
    it('adds tiers on top, up to 3', () => {
      store().addTier()
      store().addTier()
      store().addTier() // ignored: already 3
      expect(store().spec.tiers.map((t) => t.level)).toEqual([0, 1, 2])
      expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    })

    it('removes only the top tier', () => {
      store().addTier()
      store().addTier()
      store().removeTopTier()
      expect(store().spec.tiers.map((t) => t.level)).toEqual([0, 1])
    })

    it('can build a stadium from zero: remove everything, then add again', () => {
      store().removeTopTier()
      expect(store().spec.tiers).toHaveLength(0)
      expect(capacity()).toBe(0)
      store().removeTopTier() // nothing to remove: no error
      store().addTier()
      expect(store().spec.tiers[0].level).toBe(0)
      expect(capacity()).toBe(15800)
      expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    })

    it('gives every tier and section a unique id', () => {
      store().addTier()
      store().removeTopTier()
      store().addTier()
      store().addTier()
      const ids = store().spec.tiers.flatMap((t) => [t.id, ...t.sections.map((s) => s.id)])
      expect(new Set(ids).size).toBe(ids.length)
    })
  })

  describe('undo / redo', () => {
    it('undoes and redoes changes', () => {
      store().updateTier('tier-0', { rows: 30 })
      tick()
      store().addTier()
      store().undo()
      expect(store().spec.tiers).toHaveLength(1)
      store().undo()
      expect(store().spec.tiers[0].rows).toBe(25)
      store().redo()
      expect(store().spec.tiers[0].rows).toBe(30)
      store().redo()
      expect(store().spec.tiers).toHaveLength(2)
    })

    it('treats a slider drag (quick changes of the same control) as one step', () => {
      for (let rows = 26; rows <= 40; rows++) {
        store().updateTier('tier-0', { rows })
        tick(16) // one animation frame
      }
      store().undo()
      expect(store().spec.tiers[0].rows).toBe(25)
    })

    it('keeps quick changes of different controls as separate steps', () => {
      store().updateTier('tier-0', { rows: 30 })
      tick(16)
      store().updateTier('tier-0', { setback: 10 })
      store().undo()
      expect(store().spec.tiers[0]).toMatchObject({ rows: 30, setback: 8 })
    })

    it('keeps at least 20 steps', () => {
      for (let i = 0; i < 25; i++) {
        store().updateTier('tier-0', { rows: 10 + i })
        tick()
      }
      for (let i = 0; i < 20; i++) store().undo()
      expect(store().spec.tiers[0].rows).toBe(14)
    })

    it('does nothing when there is nothing to undo or redo', () => {
      const spec = store().spec
      store().undo()
      store().redo()
      expect(store().spec).toBe(spec)
    })

    it('setSpec clears the history (a loaded stadium starts fresh)', () => {
      store().updateTier('tier-0', { rows: 30 })
      store().setSpec(createDefaultSpec())
      expect(store().history.past).toHaveLength(0)
    })
  })
})

describe('roof actions', () => {
  beforeEach(() => {
    now = 2_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createDefaultSpec())
  })
  afterEach(() => vi.restoreAllMocks())

  it('changes the coverage and can undo it', () => {
    store().setRoofCoverage('full')
    expect(store().spec.roof.coverage).toBe('full')
    store().undo()
    expect(store().spec.roof.coverage).toBe('none')
  })

  it('does not add an undo step when choosing the coverage already selected', () => {
    store().setRoofCoverage('none')
    expect(store().history.past).toHaveLength(0)
  })

  it('treats moving around the color picker as one step', () => {
    for (const color of ['#111111', '#222222', '#333333']) {
      store().setRoofColor(color)
      tick(16)
    }
    expect(store().spec.roof.color).toBe('#333333')
    store().undo()
    expect(store().spec.roof.color).toBe('#d9d9d9')
  })

  it('keeps the stadium valid', () => {
    store().setRoofCoverage('partial')
    store().setRoofColor('#aa3300')
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
  })
})

describe('club identity actions', () => {
  beforeEach(() => {
    now = 3_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createDefaultSpec())
  })
  afterEach(() => vi.restoreAllMocks())

  it('renames the stadium and the club, each as one undo step', () => {
    store().setStadiumName('Estádio do Vale')
    tick()
    store().setClubName('Atlético Vale Verde')
    expect(store().spec.meta).toMatchObject({ stadiumName: 'Estádio do Vale', clubName: 'Atlético Vale Verde' })
    store().undo()
    expect(store().spec.meta.clubName).toBe('Esporte Clube Exemplo')
    store().undo()
    expect(store().spec.meta.stadiumName).toBe('Arena Nova')
  })

  it('cuts names longer than the limit, so the stadium stays valid', () => {
    store().setStadiumName('A'.repeat(MAX_NAME_LENGTH + 20))
    expect(store().spec.meta.stadiumName).toHaveLength(MAX_NAME_LENGTH)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
  })

  it('does not add an undo step when the name did not change', () => {
    store().setStadiumName('Arena Nova')
    expect(store().history.past).toHaveLength(0)
  })

  it('changes one club color; dragging in the color picker is one step', () => {
    for (const color of ['#110000', '#220000', '#cc0000']) {
      store().setClubColor('primary', color)
      tick(16)
    }
    expect(store().spec.meta.colors).toEqual({ primary: '#cc0000', secondary: '#ffffff', seat: '#1e5aa8' })
    store().undo()
    expect(store().spec.meta.colors.primary).toBe('#1e5aa8')
  })

  it('sets a seat color for one section and can go back to the default', () => {
    store().setSectionSeatColor('tier-0', 'tier-0-north', '#c8102e')
    const north = () => store().spec.tiers[0].sections.find((s) => s.id === 'tier-0-north')!
    expect(north().seatColor).toBe('#c8102e')
    expect(store().spec.tiers[0].sections.filter((s) => s.seatColor)).toHaveLength(1)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)

    tick()
    store().setSectionSeatColor('tier-0', 'tier-0-north', null)
    expect('seatColor' in north()).toBe(false)
    store().undo()
    expect(north().seatColor).toBe('#c8102e')
  })
})

describe('loadSpec', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('replaces the stadium as one step that can be undone', () => {
    const other = { ...createDefaultSpec(), meta: { ...createDefaultSpec().meta, stadiumName: 'Outro' } }
    store().loadSpec(other)
    expect(store().spec.meta.stadiumName).toBe('Outro')
    store().undo()
    expect(store().spec.meta.stadiumName).toBe('Arena Nova')
  })
})

describe('framingRequest (camera framing)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('goes up when a whole stadium arrives', () => {
    const start = store().framingRequest
    store().loadSpec(createDefaultSpec())
    store().resetSpec()
    store().setSpec(createDefaultSpec())
    expect(store().framingRequest).toBe(start + 3)
  })

  it('does not change with small edits, so the camera stays where you left it', () => {
    const start = store().framingRequest
    store().updateTier('tier-0', { rows: 30 })
    store().setClubColor('seat', '#000000')
    store().setRoofCoverage('full')
    store().addTier()
    store().undo()
    expect(store().framingRequest).toBe(start)
  })
})

describe('stadium shape', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('changes the shape as one undo step, keeping the corner choices', () => {
    store().setSectionEnabled('tier-0', 'tier-0-ne', true)
    store().setStadiumShape('rectangular')
    expect(store().spec.layout.shape).toBe('rectangular')
    expect(capacity()).toBe(15800) // the NE corner is on, but not built
    store().setStadiumShape('rounded')
    expect(capacity()).toBeGreaterThan(15800) // back again
    store().undo()
    expect(store().spec.layout.shape).toBe('rectangular')
  })

  it('does not add an undo step when choosing the shape already selected', () => {
    store().setStadiumShape('rounded')
    expect(store().history.past).toHaveLength(0)
  })
})

describe('oval end space', () => {
  beforeEach(() => {
    now = 4_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createDefaultSpec())
  })
  afterEach(() => vi.restoreAllMocks())

  it('dragging the slider is one undo step, and the stadium stays valid', () => {
    store().setStadiumShape('oval')
    tick()
    for (const meters of [31, 35, 50]) {
      store().setOvalEndSpace(meters)
      tick(16)
    }
    expect(store().spec.layout.ovalEndSpace).toBe(50)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(store().spec.layout).toMatchObject({ shape: 'oval', ovalEndSpace: 30 })
  })
})

describe('oval corners (phase 25)', () => {
  beforeEach(() => {
    now = 5_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createDefaultSpec())
    store().setStadiumShape('oval')
    tick()
  })
  afterEach(() => vi.restoreAllMocks())

  it('dragging the slider is one undo step, and the stadium stays valid', () => {
    for (const exponent of [2.5, 3, 4.5]) {
      store().setOvalExponent(exponent)
      tick(16)
    }
    expect(store().spec.layout.ovalExponent).toBe(4.5)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(store().spec.layout.ovalExponent).toBeUndefined()
  })

  it('keeps the exponent between 2 and 6', () => {
    store().setOvalExponent(9)
    expect(store().spec.layout.ovalExponent).toBe(6)
  })

  it('back to 2 removes the field: exactly the oval of before', () => {
    const before = store().spec.layout
    store().setOvalExponent(4)
    tick()
    store().setOvalExponent(1)
    expect('ovalExponent' in store().spec.layout).toBe(false)
    expect(store().spec.layout).toEqual(before)
  })
})

describe('athletics track', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('turns the track on and off as undo steps, and changes its color', () => {
    store().setStadiumShape('oval')
    store().setTrackEnabled(true)
    expect(store().spec.layout.track.enabled).toBe(true)
    store().setTrackEnabled(true) // already on: no new step
    store().setTrackColor('#3355aa')
    expect(store().spec.layout.track.color).toBe('#3355aa')
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    store().undo()
    expect(store().spec.layout.track.enabled).toBe(false)
  })
})

describe('track mode and the remodeled lower ring (phases 35 and 42)', () => {
  beforeEach(() => {
    store().setSpec(createDefaultSpec())
    store().setStadiumShape('oval')
  })

  it('takes the track out for the remodeled ring and gives everything back, as undo steps', () => {
    store().setTrackMode('track')
    const lower = store().spec.tiers[0]
    store().setTrackMode('ring')
    const ring = store().spec.layout.frontRing!
    expect(store().spec.layout.track.enabled).toBe(false)
    expect(ring.oval?.rows).toBe(lower.rows)
    expect(store().spec.tiers[0].rows).toBeGreaterThan(lower.rows)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().setTrackMode('none')
    expect(store().spec.layout.frontRing).toBeUndefined()
    expect(store().spec.layout.track.enabled).toBe(false)
    expect(store().spec.tiers[0]).toEqual(lower)
    store().undo()
    expect(store().spec.layout.frontRing).toEqual(ring)
    store().undo()
    expect(store().spec.layout.track.enabled).toBe(true)
    expect(store().spec.layout.frontRing).toBeUndefined()
  })

  it('also works from an oval without track', () => {
    store().setTrackMode('none')
    store().setTrackMode('ring')
    expect(store().spec.layout.frontRing).toBeDefined()
    store().setTrackMode('track')
    expect(store().spec.layout.frontRing).toBeUndefined()
    expect(store().spec.layout.track.enabled).toBe(true)
  })

  it('keeps the first row out of the runoff strip, rebuilds the ring and groups the slider drag', () => {
    store().setTrackMode('ring')
    store().setFrontRingSetback(0)
    expect(store().spec.layout.frontRing!.setback).toBe(store().spec.field.runoff)
    store().setFrontRingSetback(12)
    store().setFrontRingSetback(14)
    expect(store().spec.layout.frontRing!.setback).toBe(14)
    expect(store().spec.tiers[0].setback).toBe(14)
    store().undo()
    expect(store().spec.layout.frontRing!.setback).not.toBe(12)
  })

  it('with the ring, the lower tier measures are calculated: rows are not taken, the distance rebuilds the ring', () => {
    store().setTrackMode('ring')
    const ring = store().spec.tiers[0]
    store().updateTier(ring.id, { rows: 10, riserHeight: 0.6 })
    expect(store().spec.tiers[0]).toEqual(ring)
    store().updateTier(ring.id, { setback: 15, aisleEvery: 18 })
    expect(store().spec.layout.frontRing!.setback).toBe(15)
    expect(store().spec.tiers[0].setback).toBeGreaterThanOrEqual(15)
    expect(store().spec.tiers[0].aisleEvery).toBe(18)
  })

  it('no side of the lower tier gets its own measures while the ring is on', () => {
    store().setTrackMode('ring')
    store().setSectionOverrideOn('tier-0', 'tier-0-east', true)
    expect(store().spec.tiers[0].sections.find((s) => s.id === 'tier-0-east')?.override).toBeUndefined()
  })

  it('moves the benches out of the stand when the ring comes', () => {
    store().setTrackMode('track')
    store().setBenchStyle('stand')
    expect(store().spec.benches?.style).toBe('stand')
    store().setTrackMode('ring')
    expect(store().spec.benches?.style).not.toBe('stand')
    expect(store().benchesNotice).not.toBeNull()
  })
})

describe('entrances and street furniture (phase 36)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('turn on and off as undo steps, and are kept while the turnstiles are off', () => {
    store().setOperation('turnstiles', true)
    store().setOperation('entrances', true)
    store().setOperation('furniture', true)
    expect(store().spec.operation).toMatchObject({ turnstiles: true, entrances: true, furniture: true })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().setOperation('turnstiles', false)
    expect(store().spec.operation?.entrances).toBe(true)
    store().undo()
    store().undo()
    expect(store().spec.operation?.furniture).toBeFalsy()
    store().undo()
    expect(store().spec.operation?.entrances).toBeFalsy()
  })

  it('with everything off, the operation goes away (the link stays short)', () => {
    store().setOperation('entrances', true)
    store().setOperation('entrances', false)
    expect(store().spec.operation).toBeUndefined()
  })
})

describe('roof per section', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('gives one section its own coverage and can go back to the general one', () => {
    store().setRoofCoverage('full')
    store().setSectionRoofCoverage('south', 'none')
    expect(store().spec.roof.sectionCoverage).toEqual({ south: 'none' })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().setSectionRoofCoverage('south', 'none') // same: no new step
    store().setSectionRoofCoverage('south', null)
    expect('sectionCoverage' in store().spec.roof).toBe(false) // nothing left: field removed
    store().undo()
    expect(store().spec.roof.sectionCoverage).toEqual({ south: 'none' })
  })

  it('the schema refuses an unknown section or coverage', () => {
    const spec = createDefaultSpec()
    const bad = { ...spec, roof: { ...spec.roof, sectionCoverage: { middle: 'full' } } }
    expect(stadiumSpecSchema.safeParse(bad).success).toBe(false)
    const bad2 = { ...spec, roof: { ...spec.roof, sectionCoverage: { south: 'half' } } }
    expect(stadiumSpecSchema.safeParse(bad2).success).toBe(false)
  })
})

describe('end styles', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sets the style of one end, as an undo step; both back to "same" drops the field', () => {
    store().setEndStyle('south', 'open')
    expect(store().spec.layout.ends).toEqual({ north: 'same', south: 'open' })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().setEndStyle('south', 'open') // same: no new step
    store().setEndStyle('south', 'same')
    expect('ends' in store().spec.layout).toBe(false)
    store().undo()
    expect(store().spec.layout.ends?.south).toBe('open')
  })
})

describe('sector types', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))
  const side = () => store().spec.tiers[0].sections.find((s) => s.placement.kind === 'side')!
  const corner = () => store().spec.tiers[0].sections.find((s) => s.placement.kind === 'corner')!

  it('sets VIP and back to popular (field removed)', () => {
    store().setSectionSeating('tier-0', side().id, 'vip')
    expect(side().seating).toBe('vip')
    store().setSectionSeating('tier-0', side().id, 'popular')
    expect('seating' in side()).toBe(false)
  })

  it('adds a tribune only on a side; dragging its width is one undo step', () => {
    store().setSectionTribune('tier-0', corner().id, 20)
    expect(corner().tribune).toBeUndefined()
    store().setSectionTribune('tier-0', side().id, 20)
    store().setSectionTribune('tier-0', side().id, 24)
    store().setSectionTribune('tier-0', side().id, 28)
    expect(side().tribune).toEqual({ width: 28 })
    store().undo()
    expect(side().tribune).toEqual({ width: 20 })
    store().setSectionTribune('tier-0', side().id, null)
    expect('tribune' in side()).toBe(false)
  })
})

describe('seat models', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('chooses a model for a section and goes back to the default (field removed)', () => {
    const id = store().spec.tiers[0].sections[0].id
    store().setSectionSeatModel('tier-0', id, 'armchair')
    expect(store().spec.tiers[0].sections[0].seatModel).toBe('armchair')
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().setSectionSeatModel('tier-0', id, null)
    expect('seatModel' in store().spec.tiers[0].sections[0]).toBe(false)
  })
})

describe('tier seat colors and patterns', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))
  const tier = () => store().spec.tiers[0]

  it('sets a tier color and goes back to the club color', () => {
    store().setTierSeatColor('tier-0', '#ff0000')
    expect(tier().seatColor).toBe('#ff0000')
    store().setTierSeatColor('tier-0', null)
    expect('seatColor' in tier()).toBe(false)
  })

  it('a new pattern kind is its own undo step; editing its colors groups', () => {
    store().setTierSeatPattern('tier-0', { kind: 'rows', colors: ['#000000', '#ffffff'], band: 2 })
    store().setTierSeatPattern('tier-0', { kind: 'rows', colors: ['#111111', '#ffffff'], band: 2 })
    store().setTierSeatPattern('tier-0', { kind: 'rows', colors: ['#222222', '#ffffff'], band: 2 })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(tier().seatPattern?.kind).toBe('rows')
    expect(tier().seatPattern?.colors[0]).toBe('#000000')
    store().setTierSeatPattern('tier-0', null)
    expect('seatPattern' in tier()).toBe(false)
  })

  it('the tribune keeps its color when its width changes', () => {
    const id = tier().sections.find((s) => s.placement.kind === 'side')!.id
    store().setSectionTribune('tier-0', id, 20)
    store().setTribuneColor('tier-0', id, '#ffcc00')
    store().setSectionTribune('tier-0', id, 30)
    expect(tier().sections.find((s) => s.id === id)!.tribune).toEqual({ width: 30, color: '#ffcc00' })
  })
})

describe('boxes', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('turning boxes on an upper tier lifts its gap to 4 m in the same step; never on the lower tier', () => {
    store().addTier()
    const upper = () => store().spec.tiers.find((t) => t.level === 1)!
    store().setTierBoxes('tier-0', { style: 'glass', placement: 'sides' })
    expect(store().spec.tiers[0].boxes).toBeUndefined()
    const before = upper().baseHeight
    store().setTierBoxes(upper().id, { style: 'balcony', placement: 'all' })
    expect(upper().boxes).toEqual({ style: 'balcony', placement: 'all' })
    expect(upper().baseHeight).toBe(Math.max(before, 4))
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(upper().boxes).toBeUndefined()
    expect(upper().baseHeight).toBe(before)
  })
})

describe('TV booths', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('puts the booths on one tier at a time, keeps their number when moving, slider is one step', () => {
    store().addTier()
    const upperId = store().spec.tiers.find((t) => t.level === 1)!.id
    store().setBroadcastTier('tier-0')
    store().setBroadcastBooths(10)
    store().setBroadcastBooths(12)
    expect(store().spec.tiers[0].broadcast).toEqual({ booths: 12 })
    store().setBroadcastTier(upperId)
    expect('broadcast' in store().spec.tiers[0]).toBe(false)
    expect(store().spec.tiers.find((t) => t.id === upperId)!.broadcast).toEqual({ booths: 12 })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    store().undo()
    expect(store().spec.tiers[0].broadcast).toEqual({ booths: 8 })
    store().setBroadcastTier(null)
    expect(store().spec.tiers.some((t) => t.broadcast)).toBe(false)
  })
})

describe('roof style and material', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('the membrane turns the default grey roof white; a chosen color is kept', () => {
    store().pickRoof('c19')
    expect(store().spec.roof.style).toBe('membrane')
    expect(store().spec.roof.color).toBe('#f4f4f1')
    store().pickRoof('c01')
    store().setRoofColor('#123456')
    store().pickRoof('c19')
    expect(store().spec.roof.color).toBe('#123456')
  })

  it('a roof of the catalogue: own colors, gone with the next design; the plain color comes back', () => {
    store().setRoofColor('#123456')
    store().setRoofMaterial('translucent')
    store().pickRoof('c09')
    expect(store().spec.roof).toMatchObject({ style: 'catalog', design: 'c09', color: '#123456' })
    expect('material' in store().spec.roof).toBe(false)
    store().updateRoofDesign({ main: '#aa0000' })
    tick()
    store().updateRoofDesign({ accent: '#00aa00' })
    tick()
    store().updateRoofDesign({ main: null })
    expect('main' in store().spec.roof).toBe(false)
    expect(store().spec.roof.accent).toBe('#00aa00')
    store().pickRoof('c14')
    expect('accent' in store().spec.roof).toBe(false)
    store().undo()
    expect(store().spec.roof).toMatchObject({ design: 'c09', accent: '#00aa00' })
    store().pickRoof('c01')
    expect(store().spec.roof).toMatchObject({ style: 'flat', color: '#123456' })
    expect('design' in store().spec.roof || 'accent' in store().spec.roof).toBe(false)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
  })

  it('a tall structure takes the place of the retractable roof', () => {
    store().setRetractable(true)
    store().pickRoof('c29')
    expect(store().spec.roof.retractable).toBeUndefined()
    store().setRetractable(true)
    expect(store().spec.roof.retractable).toBeUndefined()
    store().pickRoof('c31')
    store().setRetractable(true)
    expect(store().spec.roof.retractable).toEqual({ closed: true })
    // Another design of the gallery: what its picture shows, so without the panels.
    store().pickRoof('c09')
    expect(store().spec.roof.retractable).toBeUndefined()
  })

  it('translucent and back to opaque (field removed)', () => {
    store().setRoofMaterial('translucent')
    expect(store().spec.roof.material).toBe('translucent')
    store().setRoofMaterial('opaque')
    expect('material' in store().spec.roof).toBe(false)
  })
})

describe('roof structure', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sets the structure and drops the field for none', () => {
    store().setRoofStructure('masts')
    expect(store().spec.roof.structure).toBe('masts')
    store().setRoofStructure('none')
    expect('structure' in store().spec.roof).toBe(false)
  })
})

describe('roof reach', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sets the reach and drops the field for all tiers', () => {
    store().setRoofReach(1)
    expect(store().spec.roof.reach).toBe(1)
    store().setRoofReach(null)
    expect('reach' in store().spec.roof).toBe(false)
  })
})

describe('retractable roof', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('turns on closed, opens, closes and turns off', () => {
    store().setRetractable(true)
    expect(store().spec.roof.retractable).toEqual({ closed: true })
    store().setRoofClosed(false)
    expect(store().spec.roof.retractable).toEqual({ closed: false })
    store().undo()
    expect(store().spec.roof.retractable).toEqual({ closed: true })
    store().setRetractable(false)
    expect('retractable' in store().spec.roof).toBe(false)
  })
})

describe('goals', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('net style and color; back to the defaults drops the block', () => {
    store().setGoalNetStyle('veil')
    expect(store().spec.goals).toEqual({ netStyle: 'veil', netColor: '#ffffff' })
    store().setGoalNetColor('#ff0000')
    store().setGoalNetColor('#ff0011')
    expect(store().spec.goals?.netColor).toBe('#ff0011')
    store().undo()
    expect(store().spec.goals?.netColor).toBe('#ffffff')
    store().setGoalNetStyle('box')
    expect('goals' in store().spec).toBe(false)
  })
})

describe('grass pattern', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sets the pattern and drops the block for plain', () => {
    store().setGrassPattern('stripes')
    expect(store().spec.pitch).toEqual({ pattern: 'stripes' })
    store().setGrassPattern('plain')
    expect('pitch' in store().spec).toBe(false)
  })
})

describe('tunnel', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('on the lower tier: kind, position (kept when the kind changes), off', () => {
    store().setTunnelKind('fixed')
    const lower = () => store().spec.tiers.find((t) => t.level === 0)!
    expect(lower().tunnel).toEqual({ kind: 'fixed', position: 'side' })
    store().setTunnelPosition('corner')
    store().setTunnelKind('retractable')
    expect(lower().tunnel).toEqual({ kind: 'retractable', position: 'corner' })
    store().setTunnelKind(null)
    expect('tunnel' in lower()).toBe(false)
  })
})

describe('ad boards', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('turn on with sample texts, edit, add, remove, colors, off', () => {
    store().setBoardsKind('static')
    expect(store().spec.boards?.texts.length).toBe(4)
    store().setBoardsKind('led')
    expect(store().spec.boards?.kind).toBe('led')
    store().setBoardText(0, '  Café Serra  ')
    expect(store().spec.boards?.texts[0]).toBe('Café Serra')
    store().setBoardText(0, '   ') // empty: ignored
    expect(store().spec.boards?.texts[0]).toBe('Café Serra')
    store().addBoardText()
    store().addBoardText()
    store().addBoardText() // at most 6
    expect(store().spec.boards?.texts.length).toBe(6)
    store().removeBoardText(5)
    expect(store().spec.boards?.texts.length).toBe(5)
    store().setBoardColor('background', '#ff0000')
    expect(store().spec.boards?.background).toBe('#ff0000')
    store().setBoardsKind(null)
    expect('boards' in store().spec).toBe(false)
  })

  it('always keeps at least one text', () => {
    store().setBoardsKind('static')
    for (let i = 0; i < 10; i++) store().removeBoardText(0)
    expect(store().spec.boards?.texts.length).toBe(1)
  })
})

describe('LED strips between tiers', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('only with boards on; off drops the field', () => {
    store().setTierStrips(true)
    expect(store().spec.boards).toBeUndefined()
    store().setBoardsKind('static')
    store().setTierStrips(true)
    expect(store().spec.boards?.tierStrips).toBe(true)
    store().setTierStrips(false)
    expect(store().spec.boards?.tierStrips).toBeUndefined()
    expect(JSON.stringify(store().spec.boards)).not.toContain('tierStrips')
  })
})

describe('vomitories', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('on every tier at once; a new tier follows; off removes the flag', () => {
    store().setVomitories(true)
    expect(store().spec.tiers.every((t) => t.vomitories)).toBe(true)
    store().addTier()
    expect(store().spec.tiers.every((t) => t.vomitories)).toBe(true)
    store().setVomitories(false)
    expect(store().spec.tiers.some((t) => 'vomitories' in t)).toBe(false)
  })
})

describe('outside exits', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('ramps, then none removes the field', () => {
    store().setExits('ramps')
    expect(store().spec.exits).toBe('ramps')
    store().setExits('none')
    expect('exits' in store().spec).toBe(false)
  })
})

describe('screens', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('first position creates the block; size and content; last position off removes it', () => {
    store().setScreenSize('large')
    expect(store().spec.screens).toBeUndefined()
    store().setScreenPosition('ends', true)
    expect(store().spec.screens).toEqual({ positions: ['ends'], size: 'medium', content: 'rotate' })
    store().setScreenSize('large')
    store().setScreenContent('score')
    expect(store().spec.screens).toMatchObject({ size: 'large', content: 'score' })
    store().setScreenPosition('ends', false)
    expect('screens' in store().spec).toBe(false)
  })
})

describe('halo', () => {
  beforeEach(() => {
    const spec = createDefaultSpec()
    store().setSpec({ ...spec, roof: { ...spec.roof, coverage: 'full' } })
  })

  it('halo and LED ring exclude each other', () => {
    store().setScreenPosition('ring', true)
    store().setScreenPosition('halo', true)
    expect(store().spec.screens?.positions).toEqual(['halo'])
    store().setScreenPosition('ring', true)
    expect(store().spec.screens?.positions).toEqual(['ring'])
  })

  it('leaves with the full roof, in the same change; undo brings both back', () => {
    store().setScreenPosition('halo', true)
    store().setScreenPosition('ends', true)
    store().setRoofCoverage('partial')
    expect(store().spec.screens?.positions).toEqual(['ends'])
    store().undo()
    expect(store().spec.roof.coverage).toBe('full')
    expect(store().spec.screens?.positions).toEqual(['halo', 'ends'])
  })
})

describe('floodlights', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('towers on and off; none drops the block', () => {
    store().setStadiumShape('rectangular')
    store().setFloodlights('towers')
    expect(store().spec.lighting).toEqual({ floodlights: 'towers' })
    store().setFloodlights('none')
    expect(store().spec.lighting).toBeUndefined()
  })

  it('towers are refused where not allowed, and go away when a change breaks the rule (undo brings them back)', () => {
    // The default stadium is rounded, corners closed: refused, nothing changes, nothing to undo.
    store().setFloodlights('towers')
    expect(store().spec.lighting).toBeUndefined()
    store().setStadiumShape('rectangular')
    store().setFloodlights('towers')
    expect(store().spec.lighting?.floodlights).toBe('towers')
    // Closing the corners takes the towers away in the same change.
    store().setStadiumShape('square')
    expect(store().spec.lighting).toBeUndefined()
    store().undo()
    expect(store().spec.layout.shape).toBe('rectangular')
    expect(store().spec.lighting?.floodlights).toBe('towers')
  })

  it('light bars only on an oval with no roof; a roof takes them away', () => {
    store().setFloodlights('bars')
    expect(store().spec.lighting).toBeUndefined()
    store().setStadiumShape('oval')
    store().setRoofCoverage('none')
    store().setFloodlights('bars')
    expect(store().spec.lighting?.floodlights).toBe('bars')
    store().setRoofCoverage('full')
    expect(store().spec.lighting).toBeUndefined()
    store().undo()
    expect(store().spec.lighting?.floodlights).toBe('bars')
  })
})

describe('LED facade', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('lives next to the floodlights; the block goes away only when both are off', () => {
    store().setFacadePattern('waves')
    expect(store().spec.lighting).toEqual({ facade: { pattern: 'waves' } })
    store().setStadiumShape('rectangular')
    store().setFloodlights('towers')
    expect(store().spec.lighting).toEqual({ facade: { pattern: 'waves' }, floodlights: 'towers' })
    store().setFacadePattern('none')
    expect(store().spec.lighting).toEqual({ floodlights: 'towers' })
    store().setFloodlights('none')
    expect(store().spec.lighting).toBeUndefined()
  })
})

describe('street lights (phase 39)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('on by default; off is kept next to the floodlights, survives losing them, and undoes', () => {
    expect(store().spec.lighting).toBeUndefined()
    store().setStreetLights(false)
    expect(store().spec.lighting).toEqual({ streetLights: false })
    store().setStadiumShape('rectangular')
    store().setFloodlights('towers')
    store().setFloodlights('none')
    expect(store().spec.lighting).toEqual({ streetLights: false })
    store().setStreetLights(true)
    expect(store().spec.lighting).toBeUndefined()
    store().undo()
    expect(store().spec.lighting).toEqual({ streetLights: false })
  })
})

describe('facade style', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('style and color; the color stays when the style changes; none drops the block', () => {
    store().setFacadeStyle('metal')
    expect(store().spec.facade).toEqual({ style: 'metal' })
    store().setFacadeColor('#123456')
    store().setFacadeStyle('glass')
    expect(store().spec.facade).toEqual({ style: 'glass', color: '#123456' })
    store().setFacadeColor(null)
    expect(store().spec.facade).toEqual({ style: 'glass' })
    store().setFacadeStyle('none')
    expect(store().spec.facade).toBeUndefined()
    store().undo()
    expect(store().spec.facade).toEqual({ style: 'glass' })
  })
})

describe('roof points (phase 30)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('a point moves with its mirrors; undo, symmetry and reset work', () => {
    store().setRoofPoint('inner', 1, 8)
    expect(store().spec.roof.points?.inner).toEqual([0, 8, 0, 0, 0, 8, 0, 8, 0, 0, 0, 8])
    store().setRoofMirror(null)
    store().setRoofPoint('inner', 1, 5)
    expect(store().spec.roof.points?.inner).toEqual([0, 5, 0, 0, 0, 8, 0, 8, 0, 0, 0, 8])
    store().undo()
    expect(store().spec.roof.points?.inner[1]).toBe(8)
    store().resetRoofPoints()
    expect(store().spec.roof).not.toHaveProperty('points')
  })
})

describe('catalogue facade', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('a design starts with its own colors; the user changes are kept apart and can be taken back', () => {
    store().updateFacade({ size: 2 })
    expect(store().spec.facade).toBeUndefined()
    store().setFacadeDesign('f13')
    store().updateFacade({ accent: '#112233' })
    store().updateFacade({ profile: 'waist' })
    store().updateFacade({ size: 1.5 })
    expect(store().spec.facade).toEqual({ style: 'catalog', design: 'f13', accent: '#112233', profile: 'waist', size: 1.5 })
    store().updateFacade({ accent: null, size: null })
    expect(store().spec.facade).toEqual({ style: 'catalog', design: 'f13', profile: 'waist' })
    store().setFacadeDesign('f07')
    expect(store().spec.facade).toEqual({ style: 'catalog', design: 'f07' })
    store().undo()
    expect(store().spec.facade?.design).toBe('f13')
  })
})

describe('structural towers', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('style; none drops the block; undo', () => {
    store().setTowerStyle('lattice')
    expect(store().spec.towers).toEqual({ style: 'lattice' })
    store().setTowerStyle('none')
    expect(store().spec.towers).toBeUndefined()
    store().undo()
    expect(store().spec.towers).toEqual({ style: 'lattice' })
  })
})

describe('decorative theme', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('theme; none drops the block; undo', () => {
    store().setDecoration('dune')
    expect(store().spec.decoration).toEqual({ theme: 'dune' })
    store().setDecoration('none')
    expect(store().spec.decoration).toBeUndefined()
    store().undo()
    expect(store().spec.decoration).toEqual({ theme: 'dune' })
  })
})

describe('stadium sign', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sides; none drops the block; undo', () => {
    store().setSign('all')
    expect(store().spec.sign).toEqual({ sides: 'all' })
    store().setSign('none')
    expect(store().spec.sign).toBeUndefined()
    store().undo()
    expect(store().spec.sign).toEqual({ sides: 'all' })
  })
})

describe('substitutes benches', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('turn on with the defaults; change seats, model, color, distance; undo; turn off', () => {
    store().setBenchStyle('pitch')
    expect(store().spec.benches).toEqual({ style: 'pitch', seats: 14, seatModel: 'shell', distance: 6 })
    store().setBenchSeats(20)
    store().setBenchSeatModel('armchair')
    store().setBenchColor('#123456')
    store().setBenchDistance(10)
    expect(store().spec.benches).toEqual({ style: 'pitch', seats: 20, seatModel: 'armchair', color: '#123456', distance: 10 })
    store().setBenchColor(null)
    expect(store().spec.benches!.color).toBeUndefined()
    store().undo()
    expect(store().spec.benches!.color).toBe('#123456')
    store().setBenchStyle('none')
    expect(store().spec.benches).toBeUndefined()
  })

  it('a distance past the limit is moved inside it', () => {
    store().setBenchStyle('pitch')
    store().setBenchDistance(90)
    expect(store().spec.benches!.distance).toBeLessThan(40)
    expect(store().benchesNotice).toBeNull()
  })

  it('an edit that leaves no room takes the benches out, says why, and undo brings them back', () => {
    store().setBenchStyle('pitch')
    const lower = store().spec.tiers.find((tier) => tier.level === 0)!
    // Pull the lower tier close to the field: no room for a pitch-level bench.
    store().updateTier(lower.id, { setback: 2 })
    expect(store().spec.tiers.find((tier) => tier.id === lower.id)!.setback).toBe(2)
    expect(store().spec.benches).toBeUndefined()
    expect(store().benchesNotice).toContain('7,3 m')
    store().undo()
    expect(store().spec.benches).toBeDefined()
    expect(store().benchesNotice).toBeNull()
  })

})

describe('club crest', () => {
  beforeEach(() => {
    store().setSpec(createDefaultSpec())
    store().setClubName('Associação Atlética Exemplo')
  })

  it('create from the club name; remove; undo brings it back', () => {
    store().createCrest()
    expect(store().spec.crest).toEqual({ shape: 'shield', pattern: 'plain', initials: 'AAE', symbol: 'none' })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().removeCrest()
    expect(store().spec.crest).toBeUndefined()
    store().undo()
    expect(store().spec.crest?.initials).toBe('AAE')
  })

  it('shape, pattern, symbol and initials (cleaned); one undo step each; nothing without a crest', () => {
    store().updateCrest({ shape: 'round' })
    expect(store().spec.crest).toBeUndefined()
    store().createCrest()
    store().updateCrest({ shape: 'diamond' })
    store().updateCrest({ pattern: 'stripes', symbol: 'star' })
    store().updateCrest({ initials: 'são 1ª!xyz' })
    expect(store().spec.crest).toEqual({ shape: 'diamond', pattern: 'stripes', initials: 'SAO1', symbol: 'star' })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(store().spec.crest?.initials).toBe('AAE')
    store().undo()
    expect(store().spec.crest?.pattern).toBe('plain')
  })

  it('colors: start from the club colors; back to them; a color change does not repeat itself', () => {
    store().createCrest()
    const club = store().spec.meta.colors
    store().setCrestColor(2, '#ff0000')
    expect(store().spec.crest?.colors).toEqual([club.primary, club.secondary, '#ff0000'])
    const before = store().spec
    store().setCrestColor(2, '#ff0000')
    expect(store().spec).toBe(before)
    store().resetCrestColors()
    expect(store().spec.crest?.colors).toBeUndefined()
  })
})

describe('club crest places', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('goal ends, roof and LED: one undo step each', () => {
    store().createCrest()
    store().updateCrest({ goalEnds: true })
    store().updateCrest({ roof: true })
    store().updateCrest({ led: true })
    expect(store().spec.crest).toMatchObject({ goalEnds: true, roof: true, led: true })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(store().spec.crest?.led).toBeUndefined()
  })
})

describe('club crest seat mosaic', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('on, change of tier, off; valid; capacity unchanged; undo', () => {
    const before = capacity()
    store().createCrest()
    store().updateCrest({ seats: { side: 'east', tier: 0 } })
    expect(store().spec.crest?.seats).toEqual({ side: 'east', tier: 0 })
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    expect(capacity()).toBe(before)
    store().updateCrest({ seats: undefined })
    expect(store().spec.crest?.seats).toBeUndefined()
    store().undo()
    expect(store().spec.crest?.seats).toEqual({ side: 'east', tier: 0 })
  })
})

describe('surroundings', () => {
  beforeEach(() => useStadiumStore.getState().setSpec(createDefaultSpec()))

  it('choose an environment, change it, take it out; undo brings it back', () => {
    const store = () => useStadiumStore.getState()
    store().setEnvironment('desert')
    expect(store().spec.surroundings).toEqual({ environment: 'desert', elements: ['plaza', 'parking', 'streets'] })
    store().setEnvironment('coast')
    expect(store().spec.surroundings).toEqual({ environment: 'coast', elements: ['plaza', 'streets', 'trees'] })
    store().setEnvironment('none')
    expect('surroundings' in store().spec).toBe(false)
    store().undo()
    expect(store().spec.surroundings).toEqual({ environment: 'coast', elements: ['plaza', 'streets', 'trees'] })
  })

  it('elements turn on and off one by one, in the order of the panel; none without an environment', () => {
    const store = () => useStadiumStore.getState()
    store().setSurroundingElement('trees', true)
    expect(store().spec.surroundings).toBeUndefined()
    store().setEnvironment('coast')
    store().setSurroundingElement('parking', true)
    expect(store().spec.surroundings!.elements).toEqual(['plaza', 'parking', 'streets', 'trees'])
    store().setSurroundingElement('plaza', false)
    store().setSurroundingElement('trees', false)
    expect(store().spec.surroundings!.elements).toEqual(['parking', 'streets'])
    store().undo()
    expect(store().spec.surroundings!.elements).toEqual(['parking', 'streets', 'trees'])
  })
})

describe('"Seguir normas" (phase 23)', () => {
  beforeEach(() => {
    store().setSpec(createDefaultSpec())
    useNoticeStore.getState().dismiss()
  })
  afterEach(() => useFeasibilityStore.setState({ followNorms: false }))

  it('with the switch off, an edit out of the norm goes through', () => {
    store().updateTier('tier-0', { rowDepth: 0.7 })
    expect(store().spec.tiers[0].rowDepth).toBe(0.7)
  })

  it('with the switch on, an edit that creates a norm warning is refused and explained', () => {
    useFeasibilityStore.setState({ followNorms: true })
    const before = store().spec
    store().updateTier('tier-0', { rowDepth: 0.7 })
    expect(store().spec).toBe(before)
    expect(store().history.past).toHaveLength(0)
    expect(useNoticeStore.getState().current?.message).toContain('Seguindo as normas')
  })

  it('with the switch on, an edit inside the norm goes through', () => {
    useFeasibilityStore.setState({ followNorms: true })
    store().updateTier('tier-0', { rowDepth: 0.9 })
    expect(store().spec.tiers[0].rowDepth).toBe(0.9)
  })

  it('with the switch on, an old stadium out of the norm can get better but not worse', () => {
    store().updateTier('tier-0', { aisleEvery: 35 })
    useFeasibilityStore.setState({ followNorms: true })
    store().updateTier('tier-0', { aisleEvery: 40 })
    expect(store().spec.tiers[0].aisleEvery).toBe(35)
    store().updateTier('tier-0', { aisleEvery: 30 })
    expect(store().spec.tiers[0].aisleEvery).toBe(30)
  })

  it('never refuses a template or a new stadium', () => {
    useFeasibilityStore.setState({ followNorms: true })
    const olympic = createFromTemplate('olympic')
    store().loadSpec(olympic)
    expect(store().spec.tiers).toEqual(olympic.tiers)
    store().updateTier('tier-0', { rowDepth: 0.7 })
    store().resetSpec()
    expect(store().spec.tiers).toEqual(createDefaultSpec().tiers)
  })
})

describe('different sides (phase 26)', () => {
  const tierId = () => store().spec.tiers[0].id
  const east = () => store().spec.tiers[0].sections.find((s) => s.placement.kind === 'side' && s.placement.side === 'east')!
  beforeEach(() => {
    now = 6_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createDefaultSpec())
    tick()
  })
  afterEach(() => vi.restoreAllMocks())

  it('marking a side as different starts with the tier values and changes nothing yet', () => {
    const before = capacity()
    store().setSectionOverrideOn(tierId(), east().id, true)
    const tier = store().spec.tiers[0]
    expect(east().override).toMatchObject({ rows: tier.rows, rake: tier.rake, setback: tier.setback })
    expect(capacity()).toBe(before)
  })

  it('dragging a side slider is one undo step, and the stadium stays valid', () => {
    store().setSectionOverrideOn(tierId(), east().id, true)
    tick()
    const rows = east().override!.rows!
    for (const step of [1, 2, 3]) {
      store().setSectionOverride(tierId(), east().id, { rows: rows + step })
      tick(16)
    }
    expect(east().override?.rows).toBe(rows + 3)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(east().override?.rows).toBe(rows)
  })

  it('back to the tier removes the override; corners are not sides', () => {
    store().setSectionOverrideOn(tierId(), east().id, true)
    store().setSectionOverrideOn(tierId(), east().id, false)
    expect(east().override).toBeUndefined()
    const corner = store().spec.tiers[0].sections.find((s) => s.placement.kind === 'corner')!
    store().setSectionOverrideOn(tierId(), corner.id, true)
    expect(store().spec.tiers[0].sections.find((s) => s.id === corner.id)!.override).toBeUndefined()
  })
})

describe('paredão de camarotes (phase 26)', () => {
  const side = (level: number, name: string) =>
    store()
      .spec.tiers.find((t) => t.level === level)!
      .sections.find((s) => s.placement.kind === 'side' && s.placement.side === name)!
  beforeEach(() => {
    now = 7_000_000
    vi.spyOn(Date, 'now').mockImplementation(() => now)
    store().setSpec(createLargeStadiumSpec())
    tick()
  })
  afterEach(() => vi.restoreAllMocks())

  it('turning a wall on turns off that side above, and one undo brings everything back', () => {
    const lower = store().spec.tiers.find((t) => t.level === 0)!
    store().setSectionBoxWall(lower.id, side(0, 'east').id, { floors: 3, style: 'glass' })
    expect(side(0, 'east').boxWall).toEqual({ floors: 3, style: 'glass' })
    expect(side(1, 'east').enabled).toBe(false)
    expect(side(2, 'east').enabled).toBe(false)
    expect(side(1, 'west').enabled).toBe(true)
    expect(stadiumSpecSchema.safeParse(store().spec).success).toBe(true)
    store().undo()
    expect(side(0, 'east').boxWall).toBeUndefined()
    expect(side(1, 'east').enabled).toBe(true)
  })

  it('dragging the floors is one undo step; turning it off turns the tiers above back on', () => {
    const lower = store().spec.tiers.find((t) => t.level === 0)!
    store().setSectionBoxWall(lower.id, side(0, 'east').id, { floors: 1, style: 'balcony' })
    tick()
    for (const floors of [2, 3, 4]) {
      store().setSectionBoxWall(lower.id, side(0, 'east').id, { floors, style: 'balcony' })
      tick(16)
    }
    expect(side(0, 'east').boxWall?.floors).toBe(4)
    store().undo()
    expect(side(0, 'east').boxWall?.floors).toBe(1)
    store().setSectionBoxWall(lower.id, side(0, 'east').id, null)
    expect(side(0, 'east').boxWall).toBeUndefined()
    expect(side(1, 'east').enabled).toBe(true)
    expect(side(2, 'east').enabled).toBe(true)
  })

  it('corners never get a wall', () => {
    const lower = store().spec.tiers.find((t) => t.level === 0)!
    const corner = lower.sections.find((s) => s.placement.kind === 'corner')!
    const before = store().spec
    store().setSectionBoxWall(lower.id, corner.id, { floors: 2, style: 'glass' })
    expect(store().spec).toBe(before)
  })
})

describe('stand finish (phase 27, step 2)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sets and takes out each choice; with none left, the block goes away', () => {
    store().updateStandFinish({ railing: 'metal', parapet: '#123456' })
    expect(store().spec.standFinish).toEqual({ railing: 'metal', parapet: '#123456' })
    store().updateStandFinish({ railing: null })
    expect(store().spec.standFinish).toEqual({ parapet: '#123456' })
    store().updateStandFinish({ parapet: null })
    expect(store().spec.standFinish).toBeUndefined()
  })

  it('the same choice again changes nothing', () => {
    store().updateStandFinish({ concrete: '#808080' })
    const before = store().spec
    store().updateStandFinish({ concrete: '#808080' })
    expect(store().spec).toBe(before)
  })

  it('a color drag is one undo step', () => {
    store().updateStandFinish({ concrete: '#808080' })
    store().updateStandFinish({ concrete: '#707070' })
    store().updateStandFinish({ concrete: '#606060' })
    store().undo()
    expect(store().spec.standFinish).toBeUndefined()
  })
})

describe('seat text (phase 27, step 3)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('creates, cleans, moves and takes out the text', () => {
    store().updateSeatText({ text: 'Ribeira 1923', side: 'north', tier: 0 })
    expect(store().spec.seatText).toEqual({ text: 'RIBEIRA 1923', side: 'north', tier: 0 })
    store().updateSeatText({ side: 'east' })
    expect(store().spec.seatText?.side).toBe('east')
    store().updateSeatText(null)
    expect(store().spec.seatText).toBeUndefined()
  })

  it('never in the section of the crest mosaic, either way', () => {
    store().createCrest()
    store().updateCrest({ seats: { side: 'east', tier: 0 } })
    const before = store().spec
    store().updateSeatText({ text: 'CLUBE', side: 'east', tier: 0 })
    expect(store().spec).toBe(before)
    store().updateSeatText({ text: 'CLUBE', side: 'north', tier: 0 })
    const withText = store().spec
    store().updateCrest({ seats: { side: 'north', tier: 0 } })
    expect(store().spec).toBe(withText)
  })
})

describe('sign colors and texts (phase 27, step 5)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('sets and clears colors and texts; changing the sides keeps them', () => {
    store().setSign('all')
    store().updateSign({ textColor: '#ffcc00', background: '#000000' })
    store().updateSign({ text: { side: 'north', text: 'Arena do Vale' } })
    expect(store().spec.sign).toEqual({ sides: 'all', textColor: '#ffcc00', background: '#000000', texts: { north: 'Arena do Vale' } })
    store().setSign('main')
    expect(store().spec.sign?.texts).toEqual({ north: 'Arena do Vale' })
    store().updateSign({ text: { side: 'north', text: '  ' }, background: null })
    expect(store().spec.sign).toEqual({ sides: 'main', textColor: '#ffcc00' })
  })
})

describe('fit to norms (phase 27, step 7)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('fixes everything in one undo step; nothing to fix changes nothing', () => {
    const before = store().spec
    expect(store().fitToNorms().changes).toEqual([])
    expect(store().spec).toBe(before)
    store().setSpec({ ...before, tiers: before.tiers.map((t) => ({ ...t, rowDepth: 0.7, aisleEvery: 36 })) })
    const broken = store().spec
    const fit = store().fitToNorms()
    expect(fit.changes.length).toBe(2)
    expect(store().spec.tiers[0].rowDepth).toBe(0.8)
    store().undo()
    expect(store().spec).toBe(broken)
  })
})

describe('free plan points (phase 28, step 2)', () => {
  beforeEach(() => store().setSpec(createDefaultSpec()))

  it('moves one point (kept within reach) as one undo step; reset brings the start back', () => {
    store().setStadiumShape('free')
    // New free plans start symmetric in both directions; this test moves one point alone.
    expect(store().spec.layout.free!.mirror).toBe('both')
    store().setFreeMirror(null)
    const start = store().spec.layout.free!.points
    store().moveFreePoint(3, [10, 60])
    const moved = store().spec.layout.free!.points
    expect(moved[3]).toEqual([10, 60])
    expect(moved.filter((_, i) => i !== 3)).toEqual(start.filter((_, i) => i !== 3))
    store().moveFreePoint(3, [10, 999])
    expect(store().spec.layout.free!.points[3]).toEqual([10, 200])
    store().undo()
    expect(store().spec.layout.free!.points).toEqual(moved)
    store().resetFreePoints()
    // Symmetry: its mirror points follow.
    store().setFreeMirror('both')
    store().moveFreePoint(1, [80, 60])
    const both = store().spec.layout.free!.points
    expect(both[1]).toEqual([80, 60])
    expect(both[11]).toEqual([80, -60])
    expect(both[5]).toEqual([-80, 60])
    expect(both[7]).toEqual([-80, -60])
    store().resetFreePoints()
    expect(store().spec.layout.free!.points).toEqual(start)
  })

  it('ignores a point that does not exist, and a stadium without a free plan', () => {
    const before = store().spec
    store().moveFreePoint(0, [1, 1])
    expect(store().spec).toBe(before)
    store().setStadiumShape('free')
    const free = store().spec
    store().moveFreePoint(12, [1, 1])
    expect(store().spec).toBe(free)
  })
})

describe('limits of the roof points', () => {
  it('the point stops at the limit, the answer says why, and it is one undo step', () => {
    const spec = createDefaultSpec()
    store().setSpec({ ...spec, roof: { ...spec.roof, coverage: 'full' } })
    expect(store().setRoofPoint('inner', 3, 2)).toBeNull()
    expect(store().setRoofPoint('height', 3, -4)).toBe('clearance')
    expect(store().setRoofPoint('height', 3, 30)).toBe('steep')
    expect(store().spec.roof.points?.height[3]).toBeLessThan(30)
    store().undo()
    expect(store().spec.roof.points?.height[3]).toBe(0)
  })
})

describe('lot actions (phase 32)', () => {
  beforeEach(() => {
    useStadiumStore.getState().setSpec(createDefaultSpec())
    useNoticeStore.getState().dismiss()
  })

  it('turns the lot on around the stadium and off again, one undo step each', () => {
    const s = useStadiumStore.getState
    s().setSite(true)
    expect(s().spec.site).toBeDefined()
    expect(stadiumSpecSchema.safeParse(s().spec).success).toBe(true)
    s().setSite(false)
    expect(s().spec.site).toBeUndefined()
    s().undo()
    expect(s().spec.site).toBeDefined()
  })

  it('refuses a change that makes the stadium pass the lot, with a notice', () => {
    const s = useStadiumStore.getState
    s().setSite(true)
    const site = s().spec.site!
    // A lot that only just holds the stadium: more rows no longer fit.
    const ext = stadiumExtents(s().spec)
    s().updateSite({ length: Math.ceil(ext.north + ext.south) + 2, offsetX: Math.round((ext.north - ext.south) / 2) })
    const before = s().spec
    s().updateTier(before.tiers[0].id, { rows: before.tiers[0].rows + 8 })
    expect(s().spec).toBe(before)
    expect(useNoticeStore.getState().current?.message).toContain('Não cabe no lote')
    // Shrinking the lot past the stadium is refused too; growing it is fine.
    s().updateSite({ length: 120 })
    expect(s().spec).toBe(before)
    s().updateSite({ length: site.length + 50 })
    expect(s().spec.site!.length).toBe(site.length + 50)
  })
})

describe('streets along the lot (phase 32, step 2)', () => {
  beforeEach(() => useStadiumStore.getState().setSpec(createLargeStadiumSpec()))

  it('lets the lot shrink over a street, and keeps the street while the stadium hangs over it', () => {
    const s = useStadiumStore.getState
    s().setSite(true)
    s().updateSite({ streets: ['north'] })
    const need = siteNeeds(s().spec)
    const all = stadiumExtents(s().spec)
    const site = s().spec.site!
    const south = site.length / 2 - site.offsetX
    const north = Math.ceil(need.north) + 1
    expect(north).toBeLessThan(all.north)
    s().updateSite({ length: north + south, offsetX: (north - south) / 2 })
    expect(s().spec.site!.length).toBe(north + south)
    // Without the street the stadium would pass the lot: refused.
    const before = s().spec
    s().updateSite({ streets: undefined })
    expect(s().spec).toBe(before)
    expect(useNoticeStore.getState().current?.message).toContain('do lado norte')
  })
})

describe('sunken stadium (phase 32, step 3)', () => {
  beforeEach(() => useStadiumStore.getState().setSpec(createDefaultSpec()))

  it('takes a depth up to where the street still meets the stands', () => {
    const s = useStadiumStore.getState
    s().setSite(true)
    const max = maxSunkenDepth(s().spec)
    s().updateSite({ sunken: { depth: max, edge: 'wall' } })
    expect(s().spec.site!.sunken).toEqual({ depth: max, edge: 'wall' })
    const before = s().spec
    if (max + 1 <= 30) {
      s().updateSite({ sunken: { depth: max + 1, edge: 'wall' } })
      expect(s().spec).toBe(before)
      expect(useNoticeStore.getState().current?.message).toContain('de rebaixo')
    }
    s().updateSite({ sunken: undefined })
    expect(s().spec.site!.sunken).toBeUndefined()
  })
})
