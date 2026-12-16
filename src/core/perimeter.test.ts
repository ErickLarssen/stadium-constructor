import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { checkFeasibility, checkFootbridges, exitGateWidthNeeded, FIGURES, turnstilesNeeded } from './feasibility'
import { operationNeeds, uefaCategory } from './figures'
import { STALL_DEPTH, STALL_WIDTH } from './surroundingElements'
import { BUS, FENCE_HEIGHT, TEAM, TV_DEPTH, fenceLine, perimeter, perimeterBoxes, rayExit, TURNSTILE } from './perimeter'
import { stadiumExtents } from './site'
import { lotEdges } from './siteCut'
import { stadiumSpecSchema } from './spec'
import { BRIDGE_WIDTH, footbridges, stadiumFootprint } from './sunkenSite'
import { SIDEWALK_WIDTH } from './siteLimits'
import { createLargeStadiumSpec } from './testStadiums'

const ON = { fence: true, turnstiles: true }

function large(extra: object = {}) {
  return { ...createLargeStadiumSpec(), operation: ON, ...extra }
}

describe('the perimeter around the stadium (phase 33, step 1)', () => {
  it('has as many turnstiles as the capacity needs, split into 8 banks', () => {
    const spec = large()
    const capacity = computeCapacity(spec)
    const p = perimeter(spec, capacity)
    expect(p.turnstiles).toBe(turnstilesNeeded(capacity))
    expect(p.banks).toHaveLength(8)
    expect(p.banks.reduce((sum, bank) => sum + bank.count, 0)).toBe(p.turnstiles)
    const counts = p.banks.map((bank) => bank.count)
    expect(Math.max(...counts) - Math.min(...counts)).toBeLessThanOrEqual(1)
  })

  it('puts the banks outside the stadium and inside the fence, apart from each other', () => {
    const spec = large()
    const p = perimeter(spec, computeCapacity(spec))
    const footprint = stadiumFootprint(spec)
    for (const bank of p.banks) {
      const d = Math.hypot(bank.x, bank.z)
      expect(d - TURNSTILE.length / 2).toBeGreaterThan(rayExit(footprint, bank.angle)!)
      expect(d + TURNSTILE.length / 2).toBeLessThan(rayExit(p.fence!, bank.angle)!)
    }
    // Neighbouring banks never touch (their half widths fit between their middles).
    p.banks.forEach((bank, i) => {
      const next = p.banks[(i + 1) % p.banks.length]
      expect(Math.hypot(bank.x - next.x, bank.z - next.z)).toBeGreaterThan((bank.width + next.width) / 2)
    })
  })

  it('keeps the fence inside the lot and around the stadium', () => {
    const base = createLargeStadiumSpec()
    const ext = stadiumExtents(base)
    const site = { length: ext.north + ext.south + 60, width: ext.east + ext.west + 60, offsetX: 0, offsetZ: 0 }
    const spec = large({ site })
    const e = lotEdges(site)
    for (const [x, z] of fenceLine(spec)) {
      expect(x).toBeLessThanOrEqual(e.north + 1e-9)
      expect(x).toBeGreaterThanOrEqual(-e.south - 1e-9)
      expect(z).toBeLessThanOrEqual(e.east + 1e-9)
      expect(z).toBeGreaterThanOrEqual(-e.west - 1e-9)
    }
    const p = perimeter(spec, computeCapacity(spec))
    expect(p.banks).toHaveLength(8)
  })

  it('opens the fence where the banks are, and draws it 2.5 m high', () => {
    const spec = large()
    const p = perimeter(spec, computeCapacity(spec))
    for (const bank of p.banks) {
      const d = rayExit(p.fence!, bank.angle)!
      const gate = [d * Math.cos(bank.angle), d * Math.sin(bank.angle)]
      for (const { from, to } of p.panels) {
        const middle = [(from[0] + to[0]) / 2, (from[1] + to[1]) / 2]
        expect(Math.hypot(middle[0] - gate[0], middle[1] - gate[1])).toBeGreaterThan(bank.width / 2)
      }
    }
    const boxes = perimeterBoxes(p)
    expect(boxes.panels.length / 16).toBe(p.panels.length)
    expect(boxes.panels[5]).toBeCloseTo(FENCE_HEIGHT, 9)
    expect(boxes.cabinets.length / 16).toBe(p.banks.reduce((sum, bank) => sum + bank.count + 1, 0))
  })

  it('draws nothing when off, and only what is on', () => {
    const base = createLargeStadiumSpec()
    expect(perimeter(base, 1000)).toEqual({ fence: null, panels: [], banks: [], turnstiles: 0, gates: [], exitWidth: 0, team: null, tv: null, vip: null })
    const fenceOnly = perimeter({ ...base, operation: { fence: true, turnstiles: false } }, computeCapacity(base))
    expect(fenceOnly.banks).toHaveLength(0)
    expect(fenceOnly.panels.length).toBeGreaterThan(0)
  })

  it('with a lake: no fence, and a bank on the sidewalk at the head of each footbridge', () => {
    const base = createLargeStadiumSpec()
    const ext = stadiumExtents(base)
    const site = { length: ext.north + ext.south + 40, width: ext.east + ext.west + 40, offsetX: 0, offsetZ: 0, sunken: { depth: 6, edge: 'wall' as const, fill: 'lake' as const } }
    const spec = large({ site })
    const p = perimeter(spec, computeCapacity(spec))
    expect(p.fence).toBeNull()
    expect(p.banks).toHaveLength(footbridges(spec).length)
    const e = lotEdges(site)
    expect(p.banks[0].x - TURNSTILE.length / 2).toBeGreaterThan(e.north)
    expect(p.banks[0].x + TURNSTILE.length / 2).toBeLessThan(e.north + SIDEWALK_WIDTH)
  })

  it('keeps the choices in the file and tells them in the feasibility panel', () => {
    const spec = large()
    expect(stadiumSpecSchema.parse(spec).operation).toEqual(ON)
    const ids = checkFeasibility(spec).map((result) => result.id)
    expect(ids).toContain('operation-turnstiles')
    expect(ids).toContain('operation-fence')
  })

  it('opens exit gates of their own, as wide as the exit flow needs, apart from the entries (step 2)', () => {
    const spec = large()
    const capacity = computeCapacity(spec)
    const p = perimeter(spec, capacity)
    const length = (g: { from: [number, number]; to: [number, number] }) => Math.hypot(g.to[0] - g.from[0], g.to[1] - g.from[1])
    const exits = p.gates.filter((g) => g.kind === 'exit')
    expect(p.exitWidth).toBeCloseTo(capacity / (82 * 8), 9)
    expect(exits.reduce((sum, g) => sum + length(g), 0)).toBeGreaterThanOrEqual(exitGateWidthNeeded(capacity))
    // Every entry is at least the accessible gate, and in front of its bank.
    const entries = p.gates.filter((g) => g.kind === 'entry')
    expect(entries.reduce((sum, g) => sum + length(g), 0)).toBeGreaterThanOrEqual(8 * FIGURES.accessibleGate)
    // No exit leaf is in front of a bank: turnstiles are not exits (§4).
    for (const g of exits) {
      for (const bank of p.banks) {
        const d = rayExit(p.fence!, bank.angle)!
        expect(Math.hypot(g.from[0] - d * Math.cos(bank.angle), g.from[1] - d * Math.sin(bank.angle))).toBeGreaterThan(bank.width / 2)
      }
    }
    // Each open panel is either drawn as a panel or as a leaf, never both.
    const boxes = perimeterBoxes(p)
    expect(boxes.leaves.length / 16).toBe(p.gates.length)
  })

  it('still has entries and exits with the fence alone', () => {
    const base = createLargeStadiumSpec()
    const fenceOnly = perimeter({ ...base, operation: { fence: true, turnstiles: false } }, computeCapacity(base))
    expect(fenceOnly.gates.some((g) => g.kind === 'exit')).toBe(true)
    expect(fenceOnly.gates.some((g) => g.kind === 'entry')).toBe(true)
  })

  it('parks the team buses on the west side, against the wall, clear of the banks and inside the fence (step 3)', () => {
    const spec = large({ operation: { ...ON, teamBuses: true } })
    const p = perimeter(spec, computeCapacity(spec))
    const team = p.team
    if (!team || 'missing' in team) throw new Error('no team area')
    expect(team.wallZ).toBeLessThan(0)
    expect(team.x2 - team.x1).toBeCloseTo(2 * BUS.length + 3 * TEAM.gap, 9)
    expect(team.buses).toHaveLength(2)
    for (const [x, z] of team.buses) {
      expect(z + BUS.width / 2).toBeLessThan(team.mixedZ)
      expect(z - BUS.width / 2).toBeGreaterThan(team.bayZ)
      expect(x - BUS.length / 2).toBeGreaterThanOrEqual(team.x1)
      expect(x + BUS.length / 2).toBeLessThanOrEqual(team.x2)
    }
    // Clear of every bank: no bank center inside the area, and the middle bank beside it.
    for (const bank of p.banks) {
      const inside = bank.x > team.x1 && bank.x < team.x2 && bank.z > team.bayZ && bank.z < team.wallZ
      expect(inside).toBe(false)
    }
    for (const x of [team.x1, team.x2]) {
      const d = rayExit(p.fence!, Math.atan2(team.bayZ, x))!
      expect(Math.hypot(x, team.bayZ)).toBeLessThan(d)
    }
    const boxes = perimeterBoxes(p)
    expect(boxes.buses.length / 16).toBe(2)
    expect(boxes.mixed.length / 16).toBe(1)
  })

  it('says why there is no team area, and keeps the choice in the file', () => {
    const base = createLargeStadiumSpec()
    const ext = stadiumExtents(base)
    const site = { length: ext.north + ext.south + 60, width: ext.east + ext.west + 60, offsetX: 0, offsetZ: 0, sunken: { depth: 6, edge: 'wall' as const, fill: 'hill' as const } }
    const hill = large({ site, operation: { ...ON, teamBuses: true } })
    expect(perimeter(hill, computeCapacity(hill)).team).toEqual({ missing: 'sunken' })
    expect(checkFeasibility(hill).find((r) => r.id === 'operation-team')?.level).toBe('warning')
    const ok = large({ operation: { fence: false, turnstiles: false, teamBuses: true } })
    expect(stadiumSpecSchema.parse(ok).operation?.teamBuses).toBe(true)
    expect(checkFeasibility(ok).find((r) => r.id === 'operation-team')?.level).toBe('info')
  })

  it('sizes the TV compound and the VIP parking by the UEFA category (step 4)', () => {
    expect(operationNeeds(4)).toEqual({ tvArea: 1000, vipSpaces: 150 })
    expect(operationNeeds(2)).toEqual({ tvArea: 400, vipSpaces: 50 })
    expect(operationNeeds(0)).toEqual({ tvArea: 300, vipSpaces: 20 })
    const spec = large({ operation: { ...ON, teamBuses: true, tvAndVip: true } })
    const capacity = computeCapacity(spec)
    const needs = operationNeeds(uefaCategory(spec.field, capacity))
    const p = perimeter(spec, capacity)
    const tv = p.tv
    const team = p.team
    if (!tv || 'missing' in tv || !team || 'missing' in team) throw new Error('no areas')
    expect((tv.x2 - tv.x1) * (tv.wallZ - tv.outZ)).toBeCloseTo(needs.tvArea, 6)
    expect(tv.wallZ - tv.outZ).toBe(TV_DEPTH)
    expect(tv.trucks.length).toBeGreaterThan(0)
    // The TV compound and the team area do not overlap.
    expect(tv.x2 <= team.x1 || team.x2 <= tv.x1).toBe(true)
    const vip = p.vip
    if (!vip || !('stalls' in vip)) throw new Error('no vip')
    expect(vip.stalls).toHaveLength(needs.vipSpaces)
    for (const [x, z] of vip.stalls) {
      // On the west half, inside the fence, apart from the banks and the two areas.
      expect(z).toBeLessThan(0)
      for (const corner of [[x - STALL_WIDTH / 2, z - STALL_DEPTH / 2], [x + STALL_WIDTH / 2, z + STALL_DEPTH / 2]]) {
        expect(Math.hypot(corner[0], corner[1])).toBeLessThan(rayExit(p.fence!, Math.atan2(corner[1], corner[0]))!)
      }
      for (const area of [[tv.x1, tv.x2, tv.outZ, tv.wallZ], [team.x1, team.x2, team.bayZ, team.wallZ]]) {
        const touches = x + STALL_WIDTH / 2 > area[0] && x - STALL_WIDTH / 2 < area[1] && z + STALL_DEPTH / 2 > area[2] && z - STALL_DEPTH / 2 < area[3]
        expect(touches).toBe(false)
      }
      for (const bank of p.banks) expect(Math.hypot(x - bank.x, z - bank.z)).toBeGreaterThan(bank.width / 2)
    }
    // No two spaces on the same spot.
    expect(new Set(vip.stalls.map(([x, z]) => `${x.toFixed(2)},${z.toFixed(2)}`)).size).toBe(vip.stalls.length)
    const boxes = perimeterBoxes(p)
    expect(boxes.trucks.length / 16).toBe(tv.trucks.length)
    expect(boxes.lines.length / 16).toBe(2 * vip.stalls.length)
    const ids = checkFeasibility(spec).filter((r) => r.id.startsWith('operation-'))
    expect(ids.find((r) => r.id === 'operation-tv')?.level).toBe('info')
    expect(ids.find((r) => r.id === 'operation-vip')?.level).toBe('info')
  })

  it('says how many VIP spaces are missing when they do not fit', () => {
    const base = createLargeStadiumSpec()
    const ext = stadiumExtents(base)
    // A lot just big enough for the stadium: no room for 150 spaces.
    const site = { length: ext.north + ext.south + 24, width: ext.east + ext.west + 24, offsetX: 0, offsetZ: 0 }
    const spec = large({ site, operation: { ...ON, tvAndVip: true } })
    const vip = checkFeasibility(spec).find((r) => r.id === 'operation-vip')
    expect(vip?.level).toBe('warning')
    expect(vip?.message).toMatch(/^Faltam \d+ das 150 vagas VIP/)
    expect(stadiumSpecSchema.parse(spec).operation?.tvAndVip).toBe(true)
  })
})

describe('the footbridges of the lake carry the exit flow (phase 33, step 6)', () => {
  it('warns when the footbridges are narrower than the exit flow needs, and not when wide enough', () => {
    const base = createLargeStadiumSpec()
    const ext = stadiumExtents(base)
    const site = { length: ext.north + ext.south + 40, width: ext.east + ext.west + 40, offsetX: 0, offsetZ: 0, sunken: { depth: 6, edge: 'wall' as const, fill: 'lake' as const } }
    const spec = { ...base, site }
    const capacity = computeCapacity(spec)
    const bridges = footbridges(spec).length
    expect(bridges * BRIDGE_WIDTH).toBeLessThan(exitGateWidthNeeded(capacity))
    const warning = checkFootbridges(spec)[0]
    expect(warning.level).toBe('warning')
    expect(warning.excess).toBeCloseTo(exitGateWidthNeeded(capacity) - bridges * BRIDGE_WIDTH, 9)
    expect(warning.message).toMatch(/^As passarelas do lago são estreitas/)
    // With hill instead of a lake, or no sunken stadium: nothing.
    expect(checkFootbridges({ ...spec, site: { ...site, sunken: { ...site.sunken, fill: 'hill' as const } } })).toEqual([])
    expect(checkFootbridges(base)).toEqual([])
  })

  it('four bridges carry up to 26.240 people in time', () => {
    // A stadium of up to 4 × 10 m × 82 × 8 = 26.240 people gets out over 4 bridges in time.
    expect(exitGateWidthNeeded(26240)).toBeCloseTo(4 * BRIDGE_WIDTH, 9)
  })
})
