import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { CANOPY, ENTRANCE, entranceLetter, entrances, FRAME, RAMP_GAP, wallHit } from './entrances'
import { exitAnchors } from './exitAnchors'
import { RAMP_OUTER_RADIUS, rampCenter } from './exitRamps'
import { perimeter, rayExit } from './perimeter'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { stadiumFootprint } from './sunkenSite'
import { createFromTemplate, STADIUM_TEMPLATES } from './templates'

const ALL = { fence: true, turnstiles: true, entrances: true }

function withEntrances(spec: StadiumSpec, operation: StadiumSpec['operation'] = ALL): StadiumSpec {
  return { ...spec, operation }
}

const of = (spec: StadiumSpec) => entrances(spec, computeCapacity(spec))

describe('entrances on the facade (phase 36, step 1)', () => {
  it('none without the option, without turnstiles, or before phase 36 (older links)', () => {
    const base = createDefaultSpec()
    expect(of(base).portals).toEqual([])
    expect(of(withEntrances(base, { fence: true, turnstiles: true })).portals).toEqual([])
    expect(of(withEntrances(base, { fence: true, turnstiles: false, entrances: true })).portals).toEqual([])
  })

  it('one portal per bank of turnstiles, lettered A, B, C... round the stadium', () => {
    const spec = withEntrances(createDefaultSpec())
    const banks = perimeter(spec, computeCapacity(spec)).banks
    const { portals, missing } = of(spec)
    expect(portals.length + missing.length).toBe(banks.length)
    const letters = [...portals.map((p) => p.letter), ...missing.map((m) => m.letter)].sort()
    expect(letters).toEqual(banks.map((_, i) => entranceLetter(i)))
    // Going round: the angle of A, B, C... only grows.
    const turns = portals
      .slice()
      .sort((a, b) => a.letter.localeCompare(b.letter))
      .map((p) => (Math.atan2(p.z, p.x) + 2 * Math.PI) % (2 * Math.PI))
    for (let i = 1; i < turns.length; i++) expect(turns[i]).toBeGreaterThan(turns[i - 1])
  })

  it('each portal is as wide as its bank, never under 1 m, and at least 2.4 m clear under the wall top', () => {
    const spec = withEntrances(createDefaultSpec())
    const banks = perimeter(spec, computeCapacity(spec)).banks
    for (const portal of of(spec).portals) {
      expect(portal.width).toBeCloseTo(Math.max(ENTRANCE.minWidth, banks[portal.bank].width))
      expect(portal.height).toBeGreaterThanOrEqual(ENTRANCE.minHeight)
      expect(portal.height).toBeLessThanOrEqual(ENTRANCE.height)
      expect(portal.height + FRAME.top).toBeLessThanOrEqual(portal.wallTop + 1e-9)
    }
  })

  it('stands on the wall, facing out of it, between the wall and its turnstiles', () => {
    for (const template of STADIUM_TEMPLATES) {
      const spec = withEntrances(createFromTemplate(template.id))
      const footprint = stadiumFootprint(spec)
      const banks = perimeter(spec, computeCapacity(spec)).banks
      for (const portal of of(spec).portals) {
        const turn = Math.atan2(portal.z, portal.x)
        const wall = rayExit(footprint, turn)!
        const at = Math.hypot(portal.x, portal.z)
        // On the wall or a little out (a flat portal on a curved wall), never inside it.
        expect(at).toBeGreaterThanOrEqual(wall - 1e-6)
        expect(at - wall).toBeLessThan(1.5)
        // Facing out: its direction points away from the center.
        expect(Math.cos(portal.angle) * portal.x + Math.sin(portal.angle) * portal.z).toBeGreaterThan(0)
        // Its canopy ends before the turnstiles.
        const bank = banks[portal.bank]
        expect(Math.hypot(bank.x, bank.z) - at).toBeGreaterThan(CANOPY.depth)
      }
    }
  })

  it('a straight wall: the portal faces straight out of it', () => {
    const spec = withEntrances({ ...createDefaultSpec(), layout: { ...createDefaultSpec().layout, shape: 'rectangular' } })
    const footprint = stadiumFootprint(spec)
    const east = wallHit(footprint, Math.PI / 2)!
    expect(east.normal).toBeCloseTo(Math.PI / 2)
    const portal = of(spec).portals.find((p) => Math.abs(Math.atan2(p.z, p.x) - Math.PI / 2) < 0.01)!
    expect(portal.angle).toBeCloseTo(Math.PI / 2)
  })

  it('slides along the wall to keep clear of the exit ramps, or is left out with the reason', () => {
    for (const template of STADIUM_TEMPLATES) {
      const spec: StadiumSpec = { ...withEntrances(createFromTemplate(template.id)), exits: 'ramps' }
      const ramps = exitAnchors(spec).map(rampCenter)
      const { portals, missing } = of(spec)
      for (const portal of portals) {
        for (const [rx, rz] of ramps) {
          // The middle of the portal is at least the ramp radius plus the gap away (the box test is stricter).
          expect(Math.hypot(rx - portal.x, rz - portal.z)).toBeGreaterThanOrEqual(RAMP_OUTER_RADIUS + RAMP_GAP - 1e-6)
        }
      }
      for (const m of missing) expect(['ramp', 'low', 'open']).toContain(m.missing)
    }
  })

  it('none in a sunken stadium (the turnstiles are up at the street)', () => {
    const base = createDefaultSpec()
    const spec = withEntrances({ ...base, site: { length: 400, width: 400, offsetX: 0, offsetZ: 0, sunken: { depth: 6, edge: 'slope' } } } as StadiumSpec)
    expect(of(spec).portals).toEqual([])
  })

  it('letters past Z stay names', () => {
    expect(entranceLetter(0)).toBe('A')
    expect(entranceLetter(7)).toBe('H')
    expect(entranceLetter(26)).toBe('AA')
  })
})

describe('entrance boxes (phase 36, step 2)', () => {
  it('three frame pieces, one opening and one canopy per portal; letter plates stay under the wall top', async () => {
    const { entranceBoxes, SIGN } = await import('./entrances')
    const list = of(withEntrances(createDefaultSpec()))
    const boxes = entranceBoxes(list)
    expect(boxes.frames.length / 16).toBe(3 * list.portals.length)
    expect(boxes.openings.length / 16).toBe(list.portals.length)
    expect(boxes.canopies.length / 16).toBe(list.portals.length)
    for (const sign of boxes.signs) {
      const portal = list.portals.find((p) => p.letter === sign.letter)!
      expect(sign.y + sign.size / 2 + SIGN.margin).toBeLessThanOrEqual(portal.wallTop + 1e-9)
    }
  })

  it('the canopy underside is the top of the opening, and the opening stands on the ground', async () => {
    const { entranceBoxes } = await import('./entrances')
    const list = of(withEntrances(createDefaultSpec()))
    const boxes = entranceBoxes(list)
    const portal = list.portals[0]
    // Matrix: column 1 is up (its y = height), translation y at index 13.
    const openingY = boxes.openings[13]
    const openingH = boxes.openings[5]
    expect(openingY - openingH / 2).toBeCloseTo(0)
    expect(openingH).toBeCloseTo(portal.height)
    const canopyY = boxes.canopies[13]
    const canopyH = boxes.canopies[5]
    expect(canopyY - canopyH / 2).toBeCloseTo(portal.height)
  })
})

describe('no portal in an open corner (phase 36, step 2)', () => {
  it('a rectangular stadium with open corners: the corner banks get no portal, with the reason', () => {
    const spec = withEntrances(createFromTemplate('classic-columns'))
    const { portals, missing } = of(spec)
    const corners = (p: { x: number; z: number }) => Math.abs(p.x) > 5 && Math.abs(p.z) > 5
    if (spec.layout.shape === 'rectangular') {
      expect(portals.filter(corners)).toEqual([])
      expect(missing.filter((m) => m.missing === 'open').length).toBe(4)
    }
  })
})
