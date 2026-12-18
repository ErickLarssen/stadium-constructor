// Detailed vehicles (phase 37, step 1): a car, the team bus, the city bus and the TV truck, made by
// code from simple pieces: headlights and taillights, windshield and windows, tyres with hubcaps,
// mirrors and the lines of the doors. Each model is split by material (body paint, glass, tyres,
// hubcaps, lights, taillights, trim), so the scene draws one InstancedMesh per part.
// Also the list of every vehicle around the stadium (where, which way, which color).
// Pure functions: no React, no three.js.
//
//   local frame of a model: length along x (front at +x), width along z (right side at +z, where
//   the bus doors are: in Brazil the doors open to the sidewalk, on the right), ground at y = 0.
//
//        ___________
//       /   |   |   \___        <- glass (greenhouse), pillars and roof in paint
//      |____|___|_______|       <- body (paint), door lines and bumpers in trim
//        (O)         (O)        <- tyres and hubcaps, under arches in the body
import { block, type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { BUS, perimeter, TV_TRUCK } from './perimeter'
import type { StadiumSpec } from './spec'
import { buildSurroundingElements } from './surroundingElements'
import { CITY_BUS, cityBusPlace, transport } from './transport'

export type VehicleKind = 'car' | 'teamBus' | 'cityBus' | 'tvTruck'
export type VehiclePart = 'body' | 'glass' | 'tyre' | 'hubcap' | 'light' | 'tail' | 'trim'
export const VEHICLE_PARTS: readonly VehiclePart[] = ['body', 'glass', 'tyre', 'hubcap', 'light', 'tail', 'trim']

/**
 * Sizes (meters). Car: a compact hatch, 4.0 × 1.72 × 1.47 m, wheels 2.5 m apart (REFERENCIAS.md §4,
 * "Veículos": ficha de um hatch de cerca de 4 m); tyre 185/65 R15, 0.62 m across (§4). Buses and the
 * TV truck: 2.6 m wide and at most 14 m long (§4, CONTRAN 882/2021), their heights a look under its
 * 4.4 m; the bus tyre 295/80 R22.5, about 1.04 m across (§4, "Veículos"). Axle positions: a look.
 */
export const VEHICLE_SIZE: Record<VehicleKind, { length: number; width: number; height: number }> = {
  car: { length: 4, width: 1.72, height: 1.47 },
  teamBus: BUS,
  cityBus: CITY_BUS,
  tvTruck: { length: TV_TRUCK.length, width: TV_TRUCK.width, height: TV_TRUCK.height },
}
const CAR_WHEEL = { radius: 0.31, width: 0.19, base: 2.5 }
const BIG_WHEEL = { radius: 0.52, width: 0.3 }
/** Sides of a tyre and of a hubcap (a look: round enough from the street, few triangles). */
const TYRE_SIDES = 10
const HUBCAP_SIDES = 8

type Outline = [number, number][]
type Parts = Record<VehiclePart, TriangleBuilder>

/**
 * A prism: a convex outline in the x-y plane (corners in order around it), stretched along z from
 * z0 to z1, with both ends closed. The bottom side is left out when `open` (it sits on the ground).
 */
function prism(out: TriangleBuilder, outline: Outline, z0: number, z1: number) {
  const n = outline.length
  let [cx, cy] = [0, 0]
  for (const [x, y] of outline) [cx, cy] = [cx + x / n, cy + y / n]
  for (let i = 0; i < n; i++) {
    const [ax, ay] = outline[i]
    const [bx, by] = outline[(i + 1) % n]
    // The side faces away from the middle of the outline.
    let [nx, ny] = [by - ay, -(bx - ax)]
    if (nx * ((ax + bx) / 2 - cx) + ny * ((ay + by) / 2 - cy) < 0) [nx, ny] = [-nx, -ny]
    const length = Math.hypot(nx, ny)
    if (length < 1e-9) continue
    out.quad([ax, ay, z0], [bx, by, z0], [bx, by, z1], [ax, ay, z1], [nx / length, ny / length, 0])
  }
  for (let i = 1; i < n - 1; i++) {
    const [a, b, c] = [outline[0], outline[i], outline[i + 1]]
    out.triangle([a[0], a[1], z0], [b[0], b[1], z0], [c[0], c[1], z0], [0, 0, -1])
    out.triangle([a[0], a[1], z1], [b[0], b[1], z1], [c[0], c[1], z1], [0, 0, 1])
  }
}

/** A box from its two corners (no bottom face). */
function box(out: TriangleBuilder, [x0, y0, z0]: Vec3, [x1, y1, z1]: Vec3) {
  block(out, [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
    [x0, y1, z0],
    [x1, y1, z0],
    [x1, y1, z1],
    [x0, y1, z1],
  ])
}

/** A regular polygon of `sides` around (x, y), radius r, with a corner straight down (a tyre touches the ground). */
function round(x: number, y: number, r: number, sides: number): Outline {
  return Array.from({ length: sides }, (_, k) => {
    const a = -Math.PI / 2 + (2 * Math.PI * k) / sides
    return [x + r * Math.cos(a), y + r * Math.sin(a)]
  })
}

/** A flat convex outline at z, facing +z (side 1) or -z (side -1): the face of a hubcap. */
function disc(out: TriangleBuilder, outline: Outline, z: number, side: number) {
  for (let i = 1; i < outline.length - 1; i++) {
    const [a, b, c] = [outline[0], outline[i], outline[i + 1]]
    out.triangle([a[0], a[1], z], [b[0], b[1], z], [c[0], c[1], z], [0, 0, side])
  }
}

/** A pair of wheels on an axle at x: the tyres just inside the body sides, the hubcaps on their outer faces. */
function axle(parts: Parts, x: number, wheel: { radius: number; width: number }, halfWidth: number) {
  for (const side of [-1, 1]) {
    const outer = side * (halfWidth - 0.02)
    const inner = outer - side * wheel.width
    prism(parts.tyre, round(x, wheel.radius, wheel.radius, TYRE_SIDES), Math.min(inner, outer), Math.max(inner, outer))
    disc(parts.hubcap, round(x, wheel.radius, wheel.radius * 0.6, HUBCAP_SIDES), outer + side * 0.01, side)
  }
}

/**
 * The body split at the wheel arches: low between and beyond the wheels, high over them, so the
 * tyres show. `top(x)` is the top line (it must not bend inward, so each piece stays convex).
 */
function archedBody(out: TriangleBuilder, xs: number[], low: number, arch: number, axles: number[], radius: number, top: (x: number) => number, halfWidth: number) {
  const cuts = [...xs]
  for (const a of axles) cuts.push(a - radius - 0.05, a + radius + 0.05)
  cuts.sort((p, q) => p - q)
  for (let i = 0; i < cuts.length - 1; i++) {
    const [x0, x1] = [cuts[i], cuts[i + 1]]
    if (x1 - x0 < 1e-6) continue
    const mid = (x0 + x1) / 2
    const bottom = axles.some((a) => Math.abs(mid - a) < radius) ? arch : low
    // The top line, sampled at the corners of the piece and where it bends in between.
    const bends = xs.filter((x) => x > x0 && x < x1).sort((p, q) => q - p)
    const outline: Outline = [[x0, bottom], [x1, bottom], [x1, top(x1)], ...bends.map((x): [number, number] => [x, top(x)]), [x0, top(x0)]]
    prism(out, outline, -halfWidth, halfWidth)
  }
}

/** A straight line through the points (x, y), in order of x. */
function line(points: [number, number][]): (x: number) => number {
  return (x) => {
    for (let i = 0; i < points.length - 1; i++) {
      const [[ax, ay], [bx, by]] = [points[i], points[i + 1]]
      if (x <= bx) return ay + ((by - ay) * (Math.max(x, ax) - ax)) / (bx - ax)
    }
    return points[points.length - 1][1]
  }
}

/** Thin strips (door lines, pillars) on both sides of the body, a little proud of it. */
function sideStrip(out: TriangleBuilder, x0: number, x1: number, y0: number, y1: number, halfWidth: number, proud = 0.006) {
  for (const side of [-1, 1]) {
    const [a, b] = [side * (halfWidth - 0.01), side * (halfWidth + proud)]
    box(out, [x0, y0, Math.min(a, b)], [x1, y1, Math.max(a, b)])
  }
}

/** A car (compact hatch). */
function buildCar(parts: Parts) {
  const { length, width, height } = VEHICLE_SIZE.car
  const [front, rear, half] = [length / 2, -length / 2, width / 2]
  const axles = [CAR_WHEEL.base / 2, -CAR_WHEEL.base / 2]
  // The body: hood sloping down to the nose, a short tail (a look).
  const belt = 0.95
  const top = line([[rear, 0.88], [rear + 0.2, belt], [0.9, belt], [front - 0.2, 0.76], [front, 0.68]])
  archedBody(parts.body, [rear, rear + 0.2, 0.9, front - 0.2, front], 0.25, 0.68, axles, CAR_WHEEL.radius, top, half)
  // The greenhouse: glass a little inside the body sides; the roof and the pillars in paint.
  const glassHalf = half - 0.11
  const [roofFront, roofRear, roofY] = [0.12, -1.5, height - 0.05]
  prism(parts.glass, [[0.92, belt], [roofFront, roofY], [roofRear, roofY], [rear + 0.12, belt]], -glassHalf, glassHalf)
  prism(parts.body, [[roofFront + 0.02, roofY], [roofRear - 0.01, roofY], [roofRear - 0.03, height], [roofFront, height]], -glassHalf - 0.01, glassHalf + 0.01)
  sideStrip(parts.body, -0.5, -0.42, belt, roofY, glassHalf)
  sideStrip(parts.body, -1.42, -1.2, belt, roofY, glassHalf)
  // Door lines; bumpers and grille; mirrors (a look).
  for (const x of [0.86, -0.46, -1.36]) sideStrip(parts.trim, x - 0.012, x + 0.012, 0.32, belt - 0.02, half)
  box(parts.trim, [front - 0.06, 0.25, -half + 0.03], [front + 0.03, 0.4, half - 0.03])
  box(parts.trim, [rear - 0.03, 0.25, -half + 0.03], [rear + 0.06, 0.42, half - 0.03])
  box(parts.trim, [front - 0.05, 0.44, -0.42], [front + 0.01, 0.56, 0.42])
  for (const side of [-1, 1]) {
    box(parts.trim, [0.78, belt + 0.02, Math.min(side * half, side * (half + 0.13))], [0.9, belt + 0.12, Math.max(side * half, side * (half + 0.13))])
    // Headlights at the corners of the nose, taillights at the back.
    box(parts.light, [front - 0.04, 0.56, Math.min(side * 0.5, side * (half - 0.06))], [front + 0.012, 0.66, Math.max(side * 0.5, side * (half - 0.06))])
    box(parts.tail, [rear - 0.012, 0.66, Math.min(side * 0.58, side * (half - 0.05))], [rear + 0.04, 0.84, Math.max(side * 0.58, side * (half - 0.05))])
  }
  for (const a of axles) axle(parts, a, CAR_WHEEL, half)
}

/** A bus: the team coach (one front door, high windows) or the city bus (three doors, low windows). */
function buildBus(parts: Parts, kind: 'teamBus' | 'cityBus') {
  const { length, width, height } = VEHICLE_SIZE[kind]
  const [front, rear, half] = [length / 2, -length / 2, width / 2]
  const coach = kind === 'teamBus'
  // A coach has a tag axle behind the drive axle (a look).
  const axles = coach ? [front - 2.7, rear + 4.6, rear + 3.2] : [front - 2.6, rear + 3.3]
  const top = line([[rear, height - 0.15], [rear + 0.15, height], [front - 0.3, height], [front, height - 0.25]])
  archedBody(parts.body, [rear, rear + 0.15, front - 0.3, front], 0.38, 2 * BIG_WHEEL.radius + 0.08, axles, BIG_WHEEL.radius, top, half)
  // The window band on both sides and the windshield, a little proud of the body.
  const [low, high] = coach ? [1.9, height - 0.35] : [1.25, height - 0.4]
  sideStrip(parts.glass, rear + 0.5, front - 0.35, low, high, half, 0.012)
  box(parts.glass, [front - 0.02, coach ? 1.4 : 1.05, -half + 0.1], [front + 0.012, height - 0.3, half - 0.1])
  box(parts.glass, [rear - 0.012, coach ? 2.4 : 1.6, -half + 0.25], [rear + 0.02, height - 0.45, half - 0.25])
  // Window pillars, about every 1.5 m (a look).
  const panes = Math.round((length - 0.85) / 1.5)
  for (let k = 1; k < panes; k++) {
    const x = rear + 0.5 + (k * (length - 0.85)) / panes
    sideStrip(parts.trim, x - 0.04, x + 0.04, low, high, half, 0.02)
  }
  // Doors on the right side (+z): glass panels with a dark frame.
  const doors = coach ? [front - 1.5] : [front - 1.3, -0.6, rear + 2.2]
  for (const x of doors) {
    box(parts.trim, [x - 0.62, 0.42, half - 0.01], [x + 0.62, high, half + 0.022])
    box(parts.glass, [x - 0.55, 0.5, half], [x + 0.55, high - 0.05, half + 0.03])
  }
  // Bumpers, mirrors on arms, the destination sign over the windshield (lit), head and taillights.
  box(parts.trim, [front - 0.05, 0.38, -half + 0.02], [front + 0.06, 0.7, half - 0.02])
  box(parts.trim, [rear - 0.06, 0.38, -half + 0.02], [rear + 0.05, 0.7, half - 0.02])
  box(parts.light, [front - 0.02, height - 0.28, -half + 0.3], [front + 0.02, height - 0.08, half - 0.3])
  for (const side of [-1, 1]) {
    const z = (a: number, b: number): [number, number] => [Math.min(side * a, side * b), Math.max(side * a, side * b)]
    const [m0, m1] = z(half - 0.05, half + 0.28)
    box(parts.trim, [front + 0.05, height - 0.9, m0], [front + 0.3, height - 0.4, m1])
    const [h0, h1] = z(half - 0.55, half - 0.1)
    box(parts.light, [front - 0.02, 0.78, h0], [front + 0.03, 0.98, h1])
    const [t0, t1] = z(half - 0.3, half - 0.08)
    box(parts.tail, [rear - 0.03, 0.8, t0], [rear + 0.02, 1.6, t1])
  }
  for (const a of axles) axle(parts, a, BIG_WHEEL, half)
}

/** The TV truck: a cab at the front, a tall white box behind it, a dish on the roof. */
function buildTruck(parts: Parts) {
  const { length, width, height } = VEHICLE_SIZE.tvTruck
  const [front, rear, half] = [length / 2, -length / 2, width / 2]
  const cabLength = 2.3
  const cabBack = front - cabLength
  const axles = [front - 1.3, rear + 3.8, rear + 2.4]
  // The cab: a rounded front, windshield and side windows, door lines, mirrors and lights.
  const cabTop = 3.1
  archedBody(parts.body, [cabBack, front - 0.35, front], 0.45, 2 * BIG_WHEEL.radius + 0.08, [axles[0]], BIG_WHEEL.radius, line([[cabBack, cabTop], [front - 0.35, cabTop], [front, cabTop - 0.3]]), half)
  box(parts.glass, [front - 0.05, 1.75, -half + 0.12], [front + 0.012, cabTop - 0.4, half - 0.12])
  sideStrip(parts.glass, cabBack + 0.6, front - 0.4, 1.75, cabTop - 0.4, half, 0.012)
  sideStrip(parts.trim, cabBack + 0.45, cabBack + 0.47, 0.5, cabTop - 0.2, half)
  box(parts.trim, [front - 0.05, 0.45, -half + 0.02], [front + 0.06, 0.75, half - 0.02])
  box(parts.trim, [front - 0.03, 0.85, -0.6], [front + 0.02, 1.4, 0.6])
  // The box: from just behind the cab to the back, on a dark chassis.
  const boxFront = cabBack - 0.15
  archedBody(parts.body, [rear, boxFront], 1.15, 1.15, [], 0, () => height, half)
  box(parts.trim, [rear + 0.3, 0.55, -half + 0.25], [boxFront, 1.15, half - 0.25])
  box(parts.trim, [rear - 0.03, 0.3, -half + 0.4], [rear + 0.03, 1.1, half - 0.4])
  // Side door of the box and the dish (on the roof, near the cab).
  sideStrip(parts.trim, -1, -0.97, 1.3, height - 0.3, half)
  sideStrip(parts.trim, 0.2, 0.23, 1.3, height - 0.3, half)
  box(parts.hubcap, [boxFront - 2.4, height, -0.9], [boxFront - 2.2, height + 1.6, 0.9])
  box(parts.trim, [boxFront - 2.1, height, -0.1], [boxFront - 1.9, height + 0.9, 0.1])
  for (const side of [-1, 1]) {
    const z = (a: number, b: number): [number, number] => [Math.min(side * a, side * b), Math.max(side * a, side * b)]
    const [m0, m1] = z(half - 0.05, half + 0.3)
    box(parts.trim, [front - 0.5, 1.8, m0], [front - 0.3, 2.5, m1])
    const [h0, h1] = z(half - 0.5, half - 0.12)
    box(parts.light, [front - 0.02, 0.85, h0], [front + 0.03, 1.05, h1])
    const [t0, t1] = z(half - 0.35, half - 0.1)
    box(parts.tail, [rear - 0.04, 0.6, t0], [rear + 0.02, 1.0, t1])
  }
  for (const a of axles) axle(parts, a, BIG_WHEEL, half)
}

const cache = new Map<VehicleKind, Record<VehiclePart, MeshData>>()

/** The model of a vehicle, one mesh per part (built once and kept). */
export function buildVehicle(kind: VehicleKind): Record<VehiclePart, MeshData> {
  const cached = cache.get(kind)
  if (cached) return cached
  const parts = Object.fromEntries(VEHICLE_PARTS.map((p) => [p, new TriangleBuilder()])) as Parts
  if (kind === 'car') buildCar(parts)
  else if (kind === 'tvTruck') buildTruck(parts)
  else buildBus(parts, kind)
  const built = Object.fromEntries(VEHICLE_PARTS.map((p) => [p, parts[p].build()])) as Record<VehiclePart, MeshData>
  cache.set(kind, built)
  return built
}

/** One vehicle in the scene: the middle of it on the ground, the way its front points, its paint. */
export interface VehiclePlacement {
  kind: VehicleKind
  x: number
  z: number
  /** The front points to (cos angle, sin angle) in the x-z plane. */
  angle: number
  color: string
}

/** The instance matrix of a placement (column-major, as three.js reads it). */
export function vehicleMatrix(p: VehiclePlacement): number[] {
  const [c, s] = [Math.cos(p.angle), Math.sin(p.angle)]
  return [c, 0, s, 0, 0, 1, 0, 0, -s, 0, c, 0, p.x, 0, p.z, 1]
}

/** The paint of the VIP cars (silver and dark, alternating), the TV trucks and the city bus (a look). */
export const VIP_CAR_COLORS = ['#b9bdc2', '#2f3439'] as const
export const TV_TRUCK_COLOR = '#f2f2ef'
export const CITY_BUS_COLOR = '#e9e7e1'

type VehicleSpec = Parameters<typeof perimeter>[0] & Parameters<typeof transport>[0] & Parameters<typeof buildSurroundingElements>[0] & Pick<StadiumSpec, 'meta'>

/**
 * Every vehicle around the stadium: the team buses (club color, doors toward the mixed zone), the TV
 * trucks (cab away from the wall), the VIP cars (in 3 of every 4 stalls, nose toward the stadium),
 * the city bus at the stop (doors toward the curb) and the cars in the lots of the surroundings.
 */
export function vehiclePlacements(spec: VehicleSpec, capacity: number): VehiclePlacement[] {
  const out: VehiclePlacement[] = []
  const p = perimeter(spec, capacity)
  if (p.team && 'buses' in p.team) {
    for (const [x, z] of p.team.buses) out.push({ kind: 'teamBus', x, z, angle: 0, color: spec.meta.colors.primary })
  }
  if (p.tv && 'trucks' in p.tv) {
    for (const [x, z] of p.tv.trucks) out.push({ kind: 'tvTruck', x, z, angle: -Math.PI / 2, color: TV_TRUCK_COLOR })
  }
  if (p.vip && 'stalls' in p.vip) {
    p.vip.stalls.forEach(([x, z], k) => {
      if (k % 4 !== 3) out.push({ kind: 'car', x, z, angle: Math.PI / 2, color: VIP_CAR_COLORS[k % 2] })
    })
  }
  const bus = cityBusPlace(transport(spec))
  if (bus) out.push({ kind: 'cityBus', ...bus, color: CITY_BUS_COLOR })
  // A lot car points along z at angle 0 (surroundingElements), along x here.
  for (const car of buildSurroundingElements(spec).cars) out.push({ kind: 'car', x: car.x, z: car.z, angle: Math.PI / 2 - car.angle, color: car.color })
  return out
}
