import { describe, expect, it } from 'vitest'
import { computeCapacity } from './capacity'
import type { MeshData } from './meshBuilder'
import { createDefaultSpec, type StadiumSpec } from './spec'
import { buildSurroundingElements, STALL_DEPTH, STALL_WIDTH } from './surroundingElements'
import { createFromTemplate } from './templates'
import { cityBusPlace, transport } from './transport'
import { buildVehicle, VEHICLE_PARTS, VEHICLE_SIZE, vehicleMatrix, vehiclePlacements, type VehicleKind } from './vehicles'

const KINDS: VehicleKind[] = ['car', 'teamBus', 'cityBus', 'tvTruck']
const triangles = (m: MeshData) => m.positions.length / 9

/** The box around every part of a model: [min x, min y, min z, max x, max y, max z]. */
function bounds(kind: VehicleKind) {
  const out = [Infinity, Infinity, Infinity, -Infinity, -Infinity, -Infinity]
  for (const part of VEHICLE_PARTS) {
    const p = buildVehicle(kind)[part].positions
    for (let i = 0; i < p.length; i += 3) {
      for (let k = 0; k < 3; k++) {
        out[k] = Math.min(out[k], p[i + k])
        out[k + 3] = Math.max(out[k + 3], p[i + k])
      }
    }
  }
  return out
}

describe('vehicle models (phase 37, step 1)', () => {
  it('every kind has a body, glass, tyres, hubcaps, lights, taillights and trim', () => {
    for (const kind of KINDS) {
      for (const part of VEHICLE_PARTS) expect(triangles(buildVehicle(kind)[part]), `${kind} ${part}`).toBeGreaterThan(0)
    }
  })

  it('stays inside its size: on the ground, as long as it is (mirrors may stick out a little)', () => {
    for (const kind of KINDS) {
      const { length, width, height } = VEHICLE_SIZE[kind]
      const [x0, y0, z0, x1, y1, z1] = bounds(kind)
      expect(y0, kind).toBeCloseTo(0, 6)
      expect(x1 - x0, kind).toBeLessThanOrEqual(length + 0.7)
      expect(x1 - x0, kind).toBeGreaterThan(length - 0.1)
      expect(z1 - z0, kind).toBeLessThanOrEqual(width + 0.7)
      // The TV truck's dish sits above the box.
      expect(y1, kind).toBeLessThanOrEqual(height + (kind === 'tvTruck' ? 1.7 : 0.01))
    }
  })

  it('a car fits a parking stall, a bus keeps to the CONTRAN limits (REFERENCIAS §4)', () => {
    expect(VEHICLE_SIZE.car.length).toBeLessThan(STALL_DEPTH)
    expect(VEHICLE_SIZE.car.width).toBeLessThan(STALL_WIDTH)
    for (const kind of ['teamBus', 'cityBus', 'tvTruck'] as const) {
      expect(VEHICLE_SIZE[kind].length).toBeLessThanOrEqual(14)
      expect(VEHICLE_SIZE[kind].width).toBeLessThanOrEqual(2.6)
      expect(VEHICLE_SIZE[kind].height).toBeLessThanOrEqual(4.4)
    }
  })

  it('keeps few triangles (cars by the hundred in the lots)', () => {
    const total = (kind: VehicleKind) => VEHICLE_PARTS.reduce((sum, part) => sum + triangles(buildVehicle(kind)[part]), 0)
    expect(total('car')).toBeLessThanOrEqual(500)
    for (const kind of ['teamBus', 'cityBus', 'tvTruck'] as const) expect(total(kind), kind).toBeLessThanOrEqual(900)
  })

  it('every normal is a unit vector', () => {
    for (const kind of KINDS) {
      for (const part of VEHICLE_PARTS) {
        const n = buildVehicle(kind)[part].normals
        for (let i = 0; i < n.length; i += 3) expect(Math.hypot(n[i], n[i + 1], n[i + 2])).toBeCloseTo(1, 5)
      }
    }
  })

  it('headlights at the front, taillights at the back', () => {
    for (const kind of KINDS) {
      const middle = (part: 'light' | 'tail') => {
        const p = buildVehicle(kind)[part].positions
        let sum = 0
        for (let i = 0; i < p.length; i += 3) sum += p[i]
        return sum / (p.length / 3)
      }
      expect(middle('light'), kind).toBeGreaterThan(VEHICLE_SIZE[kind].length / 2 - 0.1)
      expect(middle('tail'), kind).toBeLessThan(-VEHICLE_SIZE[kind].length / 2 + 0.1)
    }
  })
})

describe('where the vehicles are', () => {
  const everything = (spec: StadiumSpec): StadiumSpec => ({
    ...spec,
    surroundings: { environment: 'city', elements: ['plaza', 'parking', 'streets', 'trees'] },
    operation: { fence: true, turnstiles: true, teamBuses: true, tvAndVip: true, transport: true },
  })

  it('the matrix turns the front (+x) toward the angle', () => {
    const m = vehicleMatrix({ kind: 'car', x: 3, z: -4, angle: Math.PI / 2, color: '#fff' })
    // Column 0 is where local +x goes: +z here.
    expect(m[0]).toBeCloseTo(0, 9)
    expect(m[2]).toBeCloseTo(1, 9)
    expect([m[12], m[13], m[14]]).toEqual([3, 0, -4])
  })

  it('none without the options and the surroundings', () => {
    const spec = createDefaultSpec()
    expect(vehiclePlacements(spec, computeCapacity(spec))).toEqual([])
  })

  it('team buses in the club color, TV trucks, VIP cars, the city bus and the lot cars', () => {
    const spec = everything(createFromTemplate('oval-cauldron'))
    const list = vehiclePlacements(spec, computeCapacity(spec))
    const count = (kind: VehicleKind) => list.filter((v) => v.kind === kind).length
    expect(count('teamBus')).toBe(2)
    expect(list.filter((v) => v.kind === 'teamBus').every((v) => v.color === spec.meta.colors.primary)).toBe(true)
    expect(count('tvTruck')).toBeGreaterThan(0)
    expect(count('cityBus')).toBeLessThanOrEqual(1)
    expect(count('car')).toBeGreaterThan(buildSurroundingElements(spec).cars.length)
  })

  it('the city bus has its doors (right side) toward the curb', () => {
    const spec = everything(createFromTemplate('oval-cauldron'))
    const t = transport(spec)
    const bus = cityBusPlace(t)
    if (!t?.stop || !bus) return
    const right = [-Math.sin(bus.angle), Math.cos(bus.angle)]
    expect(right[0] * t.stop.toRoad[0] + right[1] * t.stop.toRoad[1]).toBeLessThan(-0.99)
  })

  it('lot cars park nose in, toward the line between the two rows', () => {
    const spec = everything(createDefaultSpec())
    const layout = buildSurroundingElements(spec)
    expect(layout.cars.length).toBeGreaterThan(0)
    for (const car of layout.cars) {
      const lot = layout.lots.find((l) => car.x > l.x0 && car.x < l.x1 && car.z > l.z0 && car.z < l.z1)
      expect(lot).toBeDefined()
      // The row line nearest the car is one stall deep from its middle, in the way its front points.
      const nose = [car.x + Math.sin(car.angle) * (STALL_DEPTH / 2), car.z + Math.cos(car.angle) * (STALL_DEPTH / 2)]
      const line = layout.stallLines.find((m) => m.across < 1 && Math.abs(m.z - nose[1]) < 0.01 && Math.abs(m.x - car.x) < m.along / 2)
      expect(line, `car at ${car.x.toFixed(1)}, ${car.z.toFixed(1)}`).toBeDefined()
    }
  })
})
