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

describe('paving in front of the entrances (phase 36, step 3)', () => {
  const EVERYTHING = { fence: true, turnstiles: true, teamBuses: true, tvAndVip: true, transport: true, entrances: true }

  it('two pieces (four triangles) per portal, flat at WALK_Y; nothing without the entrances', async () => {
    const { walkways, WALK_Y } = await import('./entrances')
    const spec = withEntrances(createDefaultSpec())
    const mesh = walkways(spec, computeCapacity(spec))
    expect(mesh.positions.length / 9).toBe(4 * of(spec).portals.length)
    for (let i = 1; i < mesh.positions.length; i += 3) expect(mesh.positions[i]).toBeCloseTo(WALK_Y)
    for (let i = 1; i < mesh.normals.length; i += 3) expect(mesh.normals[i]).toBe(1)
    const off = withEntrances(createDefaultSpec(), { fence: true, turnstiles: true })
    expect(walkways(off, computeCapacity(off)).positions.length).toBe(0)
  })

  it('every walkway reaches the entry gate of the fence of its bank', async () => {
    const { walkways } = await import('./entrances')
    const spec = withEntrances(createDefaultSpec())
    const capacity = computeCapacity(spec)
    const p = perimeter(spec, capacity)
    const mesh = walkways(spec, capacity)
    for (const portal of of(spec).portals) {
      const bank = p.banks[portal.bank]
      const d = rayExit(p.fence!, bank.angle)!
      const gate = [Math.cos(bank.angle) * d, Math.sin(bank.angle) * d]
      let nearest = Infinity
      for (let i = 0; i < mesh.positions.length; i += 3) nearest = Math.min(nearest, Math.hypot(mesh.positions[i] - gate[0], mesh.positions[i + 2] - gate[1]))
      // A vertex of the strip at the gate (the edges are half the gate opening away from its middle).
      expect(nearest).toBeLessThanOrEqual(bank.width / 2 + 3 + 0.01)
    }
  })

  it('never runs over the team bus bay, the TV compound or a VIP space (every template)', async () => {
    const { walkways } = await import('./entrances')
    const { STALL_DEPTH, STALL_WIDTH } = await import('./surroundingElements')
    for (const template of STADIUM_TEMPLATES) {
      const spec: StadiumSpec = { ...createFromTemplate(template.id), operation: EVERYTHING }
      const capacity = computeCapacity(spec)
      const p = perimeter(spec, capacity)
      const boxes: [string, number, number, number, number][] = []
      if (p.team && 'buses' in p.team) boxes.push(['ônibus', p.team.x1, p.team.x2, Math.min(p.team.bayZ, p.team.wallZ), Math.max(p.team.bayZ, p.team.wallZ)])
      if (p.tv && 'trucks' in p.tv) boxes.push(['TV', p.tv.x1, p.tv.x2, Math.min(p.tv.outZ, p.tv.wallZ), Math.max(p.tv.outZ, p.tv.wallZ)])
      if (p.vip && 'stalls' in p.vip) for (const [x, z] of p.vip.stalls) boxes.push(['vaga', x - STALL_WIDTH / 2, x + STALL_WIDTH / 2, z - STALL_DEPTH / 2, z + STALL_DEPTH / 2])
      const mesh = walkways(spec, capacity)
      const clashes = new Set<string>()
      // Every triangle: its points and its middle against every box (strictly inside).
      for (let t = 0; t < mesh.positions.length; t += 9) {
        const pts: [number, number][] = [0, 3, 6].map((k) => [mesh.positions[t + k], mesh.positions[t + k + 2]])
        pts.push([(pts[0][0] + pts[1][0] + pts[2][0]) / 3, (pts[0][1] + pts[1][1] + pts[2][1]) / 3])
        for (const [name, x0, x1, z0, z1] of boxes) {
          if (pts.some(([x, z]) => x > x0 + 0.05 && x < x1 - 0.05 && z > z0 + 0.05 && z < z1 - 0.05)) clashes.add(`${template.id}: ${name}`)
        }
      }
      expect([...clashes]).toEqual([])
    }
  })
})

describe('street furniture along the walkways (phase 36, step 4)', () => {
  const EVERYTHING = { fence: true, turnstiles: true, teamBuses: true, tvAndVip: true, transport: true, entrances: true, furniture: true }
  const FURNISHED = { ...ALL, furniture: true }

  it('none without its own option (step 5), or without the entrances', async () => {
    const { streetFurniture } = await import('./entrances')
    const plain = withEntrances(createDefaultSpec())
    expect(streetFurniture(plain, computeCapacity(plain)).poles.length).toBe(0)
    const noEntrances = withEntrances(createDefaultSpec(), { fence: true, turnstiles: true, furniture: true })
    expect(streetFurniture(noEntrances, computeCapacity(noEntrances)).poles.length).toBe(0)
  })
  const centers = (m: Float32Array) => Array.from({ length: m.length / 16 }, (_, i) => [m[i * 16 + 12], m[i * 16 + 13], m[i * 16 + 14]])

  it('lamps on both sides, 4.5 m tall, with a head each; benches and bins between them', async () => {
    const { LAMP, streetFurniture } = await import('./entrances')
    const spec = withEntrances(createDefaultSpec(), FURNISHED)
    const f = streetFurniture(spec, computeCapacity(spec))
    const poles = centers(f.poles)
    expect(poles.length).toBeGreaterThan(0)
    expect(poles.length % 2).toBe(0)
    expect(f.heads.length).toBe(f.poles.length)
    for (const [, y] of poles) expect(y * 2).toBeCloseTo(LAMP.height)
    expect(f.benchSeats.length).toBe(f.benchBacks.length)
    expect(f.benchSeats.length + f.bins.length).toBeGreaterThan(0)
  })

  it('stands off the paving: every piece is farther from its walkway middle than the paving edge', async () => {
    const { streetFurniture } = await import('./entrances')
    const spec = withEntrances(createDefaultSpec(), FURNISHED)
    const capacity = computeCapacity(spec)
    const banks = perimeter(spec, capacity).banks
    const f = streetFurniture(spec, capacity)
    for (const [x, , z] of [...centers(f.poles), ...centers(f.benchSeats), ...centers(f.bins)]) {
      // Distance across the nearest bank ray (the middle of its walkway).
      const across = Math.min(...banks.map((b) => Math.abs(-Math.sin(b.angle) * x + Math.cos(b.angle) * z) + (Math.cos(b.angle) * x + Math.sin(b.angle) * z < 0 ? 1e9 : 0)))
      const bank = banks.reduce((best, b) => (Math.abs(-Math.sin(b.angle) * x + Math.cos(b.angle) * z) < Math.abs(-Math.sin(best.angle) * x + Math.cos(best.angle) * z) ? b : best))
      expect(across).toBeGreaterThan(bank.width / 2 + 1.5)
    }
  })

  // Every template and all its streets: about 2.5 s alone, past the 5 s default when the machine is busy.
  it('nothing on the bus bay, the TV compound, a VIP space or an exit ramp (every template)', async () => {
    const { streetFurniture } = await import('./entrances')
    const { STALL_DEPTH, STALL_WIDTH } = await import('./surroundingElements')
    for (const template of STADIUM_TEMPLATES) {
      for (const exits of [undefined, 'ramps'] as const) {
        const spec: StadiumSpec = { ...createFromTemplate(template.id), exits, operation: EVERYTHING }
        const capacity = computeCapacity(spec)
        const p = perimeter(spec, capacity)
        const boxes: [number, number, number, number][] = []
        if (p.team && 'buses' in p.team) boxes.push([p.team.x1, p.team.x2, Math.min(p.team.bayZ, p.team.wallZ), Math.max(p.team.bayZ, p.team.wallZ)])
        if (p.tv && 'trucks' in p.tv) boxes.push([p.tv.x1, p.tv.x2, Math.min(p.tv.outZ, p.tv.wallZ), Math.max(p.tv.outZ, p.tv.wallZ)])
        if (p.vip && 'stalls' in p.vip) for (const [x, z] of p.vip.stalls) boxes.push([x - STALL_WIDTH / 2, x + STALL_WIDTH / 2, z - STALL_DEPTH / 2, z + STALL_DEPTH / 2])
        const ramps = exits ? exitAnchors(spec).map(rampCenter) : []
        const f = streetFurniture(spec, capacity)
        for (const [x, , z] of [...centers(f.poles), ...centers(f.benchSeats), ...centers(f.bins)]) {
          for (const [x0, x1, z0, z1] of boxes) expect(x > x0 && x < x1 && z > z0 && z < z1).toBe(false)
          for (const [rx, rz] of ramps) expect(Math.hypot(x - rx, z - rz)).toBeGreaterThan(RAMP_OUTER_RADIUS)
        }
      }
    }
  }, 20_000)
})

describe('without the fence (phase 36, step 5)', () => {
  it('the walkway still goes out to where the fence would be, with its furniture', async () => {
    const { streetFurniture, walkways } = await import('./entrances')
    const { fenceLine } = await import('./perimeter')
    const spec = withEntrances(createDefaultSpec(), { fence: false, turnstiles: true, entrances: true, furniture: true })
    const capacity = computeCapacity(spec)
    const mesh = walkways(spec, capacity)
    let far = 0
    for (let i = 0; i < mesh.positions.length; i += 3) far = Math.max(far, Math.hypot(mesh.positions[i], mesh.positions[i + 2]))
    const banks = perimeter(spec, capacity).banks
    const line = fenceLine(spec)
    expect(far).toBeGreaterThan(Math.min(...banks.map((b) => rayExit(line, b.angle)!)) - 3)
    expect(streetFurniture(spec, capacity).poles.length).toBeGreaterThan(0)
  })
})
