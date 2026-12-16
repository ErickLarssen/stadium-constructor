import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import { checkFeasibility, turnstilesNeeded } from './feasibility'
import { FENCE_HEIGHT, fenceLine, perimeter, perimeterBoxes, rayExit, TURNSTILE } from './perimeter'
import { stadiumExtents } from './site'
import { lotEdges } from './siteCut'
import { stadiumSpecSchema } from './spec'
import { footbridges, stadiumFootprint } from './sunkenSite'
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
    expect(perimeter(base, 1000)).toEqual({ fence: null, panels: [], banks: [], turnstiles: 0 })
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
})
