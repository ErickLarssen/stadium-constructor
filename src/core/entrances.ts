// The entrances drawn on the facade (phase 36, step 1): one portal in the outside wall for every bank of
// turnstiles of phase 33 (core/perimeter.ts), in the same direction from the field center, so from the
// street you see where the public goes in. Each gets a letter (A, B, C...) going round from the north end.
//
//   seen from above (one entrance)
//                 ┌──────────────┐  canopy (CANOPY.depth out from the wall)
//   ──wall──══════╧══ portal ════╧══════──wall──
//                       ●  (x, z): middle of the portal, on the outside face of the wall
//                       │
//                       ▼ outward (angle)
//                 ▭▭▭▭▭▭▭▭▭▭  turnstiles (TURNSTILE_SETBACK out)
//
// The portal is a flat piece in front of the wall, not a hole cut in it: the catalogue facades have
// five engines, and cutting each one is not worth it for a frame and a dark opening.
// Pure functions: no React, no three.js.

import { BENCH } from './city'
import { FIGURES } from './figures'
import { STALL_DEPTH, STALL_WIDTH } from './surroundingElements'
import { exitAnchors } from './exitAnchors'
import { RAMP_OUTER_RADIUS, rampCenter } from './exitRamps'
import { type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { fenceLine, OPENING_EXTRA, perimeter, rayExit, type TurnstileBank } from './perimeter'
import { isSunken, stadiumFootprint, stadiumWallPieces } from './sunkenSite'
import { SKIN_BOTTOM } from './facadeSkin'

type Point = [number, number]
type EntranceSpec = Parameters<typeof perimeter>[0]

/**
 * The opening: at least the clear height of a walkway, 2.4 m (REFERENCIAS.md §3 "Altura livre mínima",
 * FIFA 2.3); drawn at 3.4 m, the underside of a stadium entrance canopy sold for stadiums (§3, "Marquise
 * de entrada", [Secundária]). Never narrower than the accessible gate, 1 m (§3 "Portão acessível", FIFA 5.1).
 */
export const ENTRANCE = { minHeight: 2.4, height: 3.4, minWidth: FIGURES.accessibleGate }
/** The frame around the opening and the wall the portal needs above it (a look). */
export const FRAME = { side: 0.6, top: 0.8, depth: 0.4 }
/** The canopy over the portal: how far out, how thick, how much wider than the frame each side (a look). */
export const CANOPY = { depth: 3, thickness: 0.35, extra: 0.5 }
/** Room kept between a portal and an exit ramp (a look, as TOWER_GAP). */
export const RAMP_GAP = 1.5
/**
 * The outline of the stadium bridges the open corners (a rectangular stadium) with straight lines: a
 * portal farther than this from a real piece of wall stands in such a gap, so it is left out (a look:
 * a flat portal on a curved wall moves out less than this).
 */
export const ON_WALL = 2
/** How far a portal may slide along the wall to clear a ramp before it is left out (a look). */
export const MAX_SLIDE = 25

export interface Entrance {
  /** 'A', 'B'...: one per bank of turnstiles, going round from the north end (+x) toward the east (+z). */
  letter: string
  /** Middle of the portal at the ground, on the outside face of the wall (world). */
  x: number
  z: number
  /** Outward direction of the portal (radians, 0 = +x): straight out of the wall, not along the ray. */
  angle: number
  /** Clear opening (meters). */
  width: number
  height: number
  /** Top of the wall there: the frame and the letter stay under it. */
  wallTop: number
  /** Index of its bank in perimeter().banks. */
  bank: number
}

/** Why a bank has no portal. */
export type EntranceMissing = { letter: string; bank: number; missing: 'low' | 'ramp' | 'open' }

export interface Entrances {
  portals: Entrance[]
  missing: EntranceMissing[]
}

const NONE: Entrances = { portals: [], missing: [] }

/** The letter of the i-th entrance: A to Z, then AA, AB... (more than 26 banks never happens, but it stays a name). */
export function entranceLetter(i: number): string {
  const letter = String.fromCharCode(65 + (i % 26))
  return i < 26 ? letter : entranceLetter(Math.floor(i / 26) - 1) + letter
}

/**
 * The entrances of a stadium, or none: they need the turnstiles (their banks say where and how wide) and
 * the option itself (operation.entrances). A sunken stadium has its turnstiles up at the street, away
 * from the wall: no portal there.
 */
export function entrances(spec: EntranceSpec, capacity: number): Entrances {
  const operation = spec.operation
  if (!operation?.turnstiles || !operation.entrances || isSunken(spec.site)) return NONE
  const banks = perimeter(spec, capacity).banks
  const footprint = stadiumFootprint(spec)
  if (banks.length === 0 || footprint.length < 3) return NONE
  const tops = stadiumWallPieces(spec)
  const ramps = spec.exits === 'ramps' ? exitAnchors(spec).map(rampCenter) : []
  // In order round the stadium from +x, so the letters go A, B, C... the same way every time.
  const order = banks.map((bank, i) => ({ bank, i, turn: (bank.angle + 2 * Math.PI) % (2 * Math.PI) })).sort((a, b) => a.turn - b.turn)
  const out: Entrances = { portals: [], missing: [] }
  order.forEach(({ bank, i }, k) => {
    const letter = entranceLetter(k)
    const portal = placePortal(footprint, bank, ramps)
    if (!portal) return void out.missing.push({ letter, bank: i, missing: 'ramp' })
    const wallTop = topAt(tops, portal.x, portal.z)
    if (wallTop === null) return void out.missing.push({ letter, bank: i, missing: 'open' })
    const height = Math.min(ENTRANCE.height, wallTop - FRAME.top)
    if (height < ENTRANCE.minHeight) return void out.missing.push({ letter, bank: i, missing: 'low' })
    out.portals.push({ letter, ...portal, height, wallTop, bank: i })
  })
  return out
}

/**
 * Where the portal of a bank goes: where its ray meets the wall, facing straight out of the wall there,
 * as wide as the bank. Slid along the wall (both ways, a meter at a time) when it would touch an exit
 * ramp; null when no place within MAX_SLIDE is clear.
 */
function placePortal(footprint: readonly Point[], bank: TurnstileBank, ramps: readonly Point[]): Omit<Entrance, 'letter' | 'height' | 'wallTop' | 'bank'> | null {
  const width = Math.max(ENTRANCE.minWidth, bank.width)
  for (let slide = 0; slide <= MAX_SLIDE; slide++) {
    for (const sign of slide === 0 ? [1] : [1, -1]) {
      const portal = portalAt(footprint, bank.angle, sign * slide, width)
      if (portal && clearOfRamps(portal, ramps)) return portal
    }
  }
  return null
}

/** The portal `slide` meters along the wall from where the ray at `angle` meets it (positive: turning +). */
function portalAt(footprint: readonly Point[], angle: number, slide: number, width: number) {
  const hit = wallHit(footprint, angle)
  if (!hit) return null
  const along: Point = [-Math.sin(hit.normal), Math.cos(hit.normal)]
  let [x, z] = [hit.point[0] + along[0] * slide, hit.point[1] + along[1] * slide]
  // Back onto the wall (a slide along a curve leaves it a little).
  const turned = Math.atan2(z, x)
  const again = wallHit(footprint, turned)
  if (!again) return null
  ;[x, z] = again.point
  // A flat portal on a curved wall: its ends must not sink in, so it moves out by what the wall bulges.
  const side: Point = [-Math.sin(again.normal), Math.cos(again.normal)]
  let out = 0
  for (const s of [-1, 1]) {
    const end: Point = [x + side[0] * s * (width / 2 + FRAME.side), z + side[1] * s * (width / 2 + FRAME.side)]
    const wall = rayExit(footprint, Math.atan2(end[1], end[0]))
    if (wall !== null) {
      const ahead = (wall - Math.hypot(end[0], end[1])) * Math.cos(Math.atan2(end[1], end[0]) - again.normal)
      out = Math.max(out, ahead)
    }
  }
  return { x: x + Math.cos(again.normal) * out, z: z + Math.sin(again.normal) * out, angle: again.normal, width }
}

/** Where the ray at `angle` leaves the wall outline, and the outward direction of the wall piece there. */
export function wallHit(footprint: readonly Point[], angle: number): { point: Point; normal: number } | null {
  const [dx, dz] = [Math.cos(angle), Math.sin(angle)]
  let best: { t: number; i: number } | null = null
  for (let i = 0; i < footprint.length; i++) {
    const [ax, az] = footprint[i]
    const [bx, bz] = footprint[(i + 1) % footprint.length]
    const [ex, ez] = [bx - ax, bz - az]
    const den = dx * ez - dz * ex
    if (Math.abs(den) < 1e-12) continue
    const t = (ax * ez - az * ex) / den
    const u = (ax * dz - az * dx) / den
    if (t > 0 && u >= -1e-9 && u <= 1 + 1e-9 && (!best || t > best.t)) best = { t, i }
  }
  if (!best) return null
  const [ax, az] = footprint[best.i]
  const [bx, bz] = footprint[(best.i + 1) % footprint.length]
  // Of the two directions across the piece, the one pointing away from the center.
  let normal = Math.atan2(-(bx - ax), bz - az)
  if (Math.cos(normal) * dx + Math.sin(normal) * dz < 0) normal += Math.PI
  return { point: [dx * best.t, dz * best.t], normal: Math.atan2(Math.sin(normal), Math.cos(normal)) }
}

/** The portal and its canopy (a box `width + frame` wide, CANOPY.depth out) keep RAMP_GAP from every ramp. */
function clearOfRamps(portal: { x: number; z: number; angle: number; width: number }, ramps: readonly Point[]): boolean {
  const half = portal.width / 2 + FRAME.side + CANOPY.extra
  const [c, s] = [Math.cos(portal.angle), Math.sin(portal.angle)]
  return ramps.every(([rx, rz]) => {
    // The ramp center in the portal's own frame: `out` from the wall, `side` along it.
    const [px, pz] = [rx - portal.x, rz - portal.z]
    const out = px * c + pz * s
    const side = -px * s + pz * c
    const dx = Math.max(0, Math.abs(side) - half)
    const dz = Math.max(0, out - CANOPY.depth, -out)
    return Math.hypot(dx, dz) >= RAMP_OUTER_RADIUS + RAMP_GAP
  })
}

/** Top of the wall at the piece nearest to (x, z), or null when the wall does not come down to the ground there. */
function topAt(pieces: readonly { a: Point; b: Point; top: number; bottom: number }[], x: number, z: number): number | null {
  let best: { distance: number; top: number; bottom: number } | null = null
  for (const { a, b, top, bottom } of pieces) {
    const [ex, ez] = [b[0] - a[0], b[1] - a[1]]
    const length2 = ex * ex + ez * ez
    const t = length2 === 0 ? 0 : Math.max(0, Math.min(1, ((x - a[0]) * ex + (z - a[1]) * ez) / length2))
    const distance = Math.hypot(x - (a[0] + t * ex), z - (a[1] + t * ez))
    if (!best || distance < best.distance) best = { distance, top, bottom }
  }
  // In an open corner there is no wall, and over a street (phase 32) the skin starts high up and the
  // ground floor is open: no wall to put a portal on.
  return best && best.distance <= ON_WALL && best.bottom <= SKIN_BOTTOM + 1e-6 ? best.top : null
}

/** The letter plate on the wall above the portal: its size and the gap over the frame (a look). */
export const SIGN = { size: 1.6, gap: 0.3, margin: 0.2 }
/**
 * Everything of the portal starts this far out of the wall, so no face lies on the wall and flickers with
 * it (a look); the dark opening is this thick.
 */
const WALL_CLEAR = 0.05
const OPENING_OUT = 0.05

/** What the scene draws: unit-box matrices (column-major) and the letter plates. */
export interface EntranceBoxes {
  /** Pillars and lintel (steel). */
  frames: Float32Array
  /** The dark opening in front of the wall. */
  openings: Float32Array
  canopies: Float32Array
  /** A square plate facing out (angle) with the letter, its middle at (x, y, z); only where the wall is tall enough. */
  signs: { letter: string; x: number; y: number; z: number; angle: number; size: number }[]
}

/** A unit box `w` along the wall, `h` up, `d` out of it, its middle `out` meters out of the wall at height y. */
function portalBox(target: number[], portal: Entrance, along: number, out: number, y: number, w: number, h: number, d: number) {
  const [nx, nz] = [Math.cos(portal.angle), Math.sin(portal.angle)]
  const [tx, tz] = [-nz, nx]
  const x = portal.x + tx * along + nx * (out + WALL_CLEAR)
  const z = portal.z + tz * along + nz * (out + WALL_CLEAR)
  // Columns: along the wall (w), up (h), out of it (d); then the position.
  target.push(tx * w, 0, tz * w, 0, 0, h, 0, 0, nx * d, 0, nz * d, 0, x, y, z, 1)
}

export function entranceBoxes(list: Entrances): EntranceBoxes {
  const frames: number[] = []
  const openings: number[] = []
  const canopies: number[] = []
  const signs: EntranceBoxes['signs'] = []
  for (const portal of list.portals) {
    const { width: w, height: h } = portal
    const top = h + FRAME.top
    for (const side of [-1, 1]) portalBox(frames, portal, side * (w / 2 + FRAME.side / 2), FRAME.depth / 2, top / 2, FRAME.side, top, FRAME.depth)
    // The lintel above the canopy (they would overlap and flicker).
    const lintel = FRAME.top - CANOPY.thickness
    portalBox(frames, portal, 0, FRAME.depth / 2, top - lintel / 2, w, lintel, FRAME.depth)
    portalBox(openings, portal, 0, OPENING_OUT / 2, h / 2, w, h, OPENING_OUT)
    // The canopy: its underside at the top of the opening, out from the wall.
    portalBox(canopies, portal, 0, CANOPY.depth / 2, h + CANOPY.thickness / 2, w + 2 * (FRAME.side + CANOPY.extra), CANOPY.thickness, CANOPY.depth)
    const y = top + SIGN.gap + SIGN.size / 2
    if (y + SIGN.size / 2 + SIGN.margin <= portal.wallTop) {
      const out = WALL_CLEAR + FRAME.depth / 2
      signs.push({ letter: portal.letter, x: portal.x + Math.cos(portal.angle) * out, y, z: portal.z + Math.sin(portal.angle) * out, angle: portal.angle, size: SIGN.size })
    }
  }
  return { frames: new Float32Array(frames), openings: new Float32Array(openings), canopies: new Float32Array(canopies), signs }
}

/**
 * The paving in front of the entrances (step 3): a strip from every portal to its turnstiles and on to the
 * entry gate of the fence, the way the public walks in. Its width at each end: the canopy at the portal,
 * the bank plus WALK_MARGIN at the turnstiles, the gate opening (OPENING_EXTRA a side, perimeter.ts) at
 * the fence. Without a fence it still goes to where the fence would be (the edge of the lot or of the
 * plaza, or FENCE_FREE out: fenceLine), so the furniture has room; WALK_PAST beyond the turnstiles only
 * if that line is not found. (Numbers: a look.)
 */
export const WALK_MARGIN = 1.5
export const WALK_PAST = 6
/** Height of the paving: above the plaza (-0.03) and the asphalt (0), under the painted lines (0.02). */
export const WALK_Y = 0.01

/** One cross line of the walkway: its middle, the direction along it (radians), half its width. */
interface WalkLine {
  x: number
  z: number
  along: number
  half: number
}

export function walkways(spec: EntranceSpec, capacity: number): MeshData {
  const list = entrances(spec, capacity)
  const out = new TriangleBuilder()
  if (list.portals.length === 0) return out.build()
  const p = perimeter(spec, capacity)
  const outerLine = p.fence ?? fenceLine(spec)
  for (const portal of list.portals) {
    const bank = p.banks[portal.bank]
    const lines: WalkLine[] = [
      { x: portal.x, z: portal.z, along: portal.angle + Math.PI / 2, half: portal.width / 2 + FRAME.side + CANOPY.extra },
      { x: bank.x, z: bank.z, along: bank.angle + Math.PI / 2, half: bank.width / 2 + WALK_MARGIN },
    ]
    const gate = rayExit(outerLine, bank.angle)
    const end = gate ?? Math.hypot(bank.x, bank.z) + WALK_PAST
    const half = p.fence ? Math.max(FIGURES.accessibleGate / 2, bank.width / 2 + OPENING_EXTRA) : bank.width / 2 + WALK_MARGIN
    lines.push({ x: Math.cos(bank.angle) * end, z: Math.sin(bank.angle) * end, along: bank.angle + Math.PI / 2, half })
    for (let i = 0; i < lines.length - 1; i++) {
      const [a, b] = [edges(lines[i]), edges(lines[i + 1])]
      // Counterclockwise seen from above (normal up): left of a, right of a, right of b, left of b.
      out.quad(a.right, a.left, b.left, b.right, [0, 1, 0])
    }
  }
  return out.build()
}

/** The two ends of a cross line, at WALK_Y. "left" is the side the `along` direction points to. */
function edges(line: WalkLine): { left: Vec3; right: Vec3 } {
  const [ax, az] = [Math.cos(line.along) * line.half, Math.sin(line.along) * line.half]
  return { left: [line.x + ax, WALK_Y, line.z + az], right: [line.x - ax, WALK_Y, line.z - az] }
}

/**
 * Street furniture along the walkways (step 4). No norm gives these sizes (REFERENCIAS.md §4, "Mobiliário
 * na calçada"): the lamps, the bins and their spacing are a look; the benches are the ones of the city
 * squares (city.ts BENCH). Everything stands FURNITURE_OFF out from the edge of the paving, as the Rio
 * sidewalk rule keeps furniture 0.50 m from the curb (§4).
 */
export const LAMP = { height: 4.5, spacing: 15, pole: 0.14, head: { length: 0.7, height: 0.16, depth: 0.32 } }
export const BIN = { size: 0.45, height: 0.9 }
export const FURNITURE_OFF = 0.5
/** Furniture starts this far past the turnstiles and stops this far before the gate (a look). */
const FURNITURE_START = 4
const FURNITURE_END = 3
/** A walkway at least this long between those points gets lamps at both ends (a look). */
const MIN_TWO_LAMPS = 6
/** Room kept from the bus bay, the TV compound, the VIP spaces and the exit ramps (a look). */
const FURNITURE_CLEAR = 1

export interface StreetFurniture {
  poles: Float32Array
  /** The lamp heads (lit at night). */
  heads: Float32Array
  benchSeats: Float32Array
  benchBacks: Float32Array
  bins: Float32Array
}

/** A unit box at (x, y-middle, z), `w` along the direction `along` (radians), `h` up, `d` across. */
function box(target: number[], along: number, x: number, y: number, z: number, w: number, h: number, d: number) {
  const [c, s] = [Math.cos(along), Math.sin(along)]
  target.push(c * w, 0, s * w, 0, 0, h, 0, 0, -s * d, 0, c * d, 0, x, y, z, 1)
}

/** The furniture needs its own option (operation.furniture) and the entrances (their walkways). */
export function streetFurniture(spec: EntranceSpec, capacity: number): StreetFurniture {
  const poles: number[] = []
  const heads: number[] = []
  const benchSeats: number[] = []
  const benchBacks: number[] = []
  const bins: number[] = []
  const list = spec.operation?.furniture ? entrances(spec, capacity) : NONE
  const p = perimeter(spec, capacity)
  // What the furniture keeps clear of: boxes [x0, x1, z0, z1] and circles (the ramps).
  const boxes: [number, number, number, number][] = []
  if (p.team && 'buses' in p.team) boxes.push([p.team.x1, p.team.x2, Math.min(p.team.bayZ, p.team.wallZ), Math.max(p.team.bayZ, p.team.wallZ)])
  if (p.tv && 'trucks' in p.tv) boxes.push([p.tv.x1, p.tv.x2, Math.min(p.tv.outZ, p.tv.wallZ), Math.max(p.tv.outZ, p.tv.wallZ)])
  if (p.vip && 'stalls' in p.vip) for (const [x, z] of p.vip.stalls) boxes.push([x - STALL_WIDTH / 2, x + STALL_WIDTH / 2, z - STALL_DEPTH / 2, z + STALL_DEPTH / 2])
  const ramps = spec.exits === 'ramps' ? exitAnchors(spec).map(rampCenter) : []
  const free = (x: number, z: number, reach: number) =>
    boxes.every(([x0, x1, z0, z1]) => x < x0 - reach - FURNITURE_CLEAR || x > x1 + reach + FURNITURE_CLEAR || z < z0 - reach - FURNITURE_CLEAR || z > z1 + reach + FURNITURE_CLEAR) &&
    ramps.every(([rx, rz]) => Math.hypot(x - rx, z - rz) > RAMP_OUTER_RADIUS + reach + FURNITURE_CLEAR)

  for (const portal of list.portals) {
    const bank = p.banks[portal.bank]
    const from = Math.hypot(bank.x, bank.z) + FURNITURE_START
    const gate = rayExit(p.fence ?? fenceLine(spec), bank.angle)
    const to = (gate ?? Math.hypot(bank.x, bank.z) + WALK_PAST) - FURNITURE_END
    if (to <= from) continue
    // The paving widens from the bank (half at the bank) to the gate (half at the gate).
    const halfBank = bank.width / 2 + WALK_MARGIN
    const halfGate = p.fence ? Math.max(FIGURES.accessibleGate / 2, bank.width / 2 + OPENING_EXTRA) : halfBank
    const start = Math.hypot(bank.x, bank.z)
    const end = gate ?? start + WALK_PAST
    const halfAt = (r: number) => halfBank + ((halfGate - halfBank) * (r - start)) / Math.max(1e-9, end - start)
    const [ux, uz] = [Math.cos(bank.angle), Math.sin(bank.angle)]
    const [sx, sz] = [-uz, ux]
    // Lamps about LAMP.spacing apart; a walkway of MIN_TWO_LAMPS or more gets one at each end, with a
    // bench and a bin between them; a shorter one, a single pair.
    const count = to - from >= MIN_TWO_LAMPS ? Math.max(1, Math.round((to - from) / LAMP.spacing)) : 0
    const lamps = Array.from({ length: count + 1 }, (_, k) => from + ((to - from) * k) / Math.max(1, count))
    lamps.forEach((r, k) => {
      for (const side of [-1, 1]) {
        const off = side * (halfAt(r) + FURNITURE_OFF + LAMP.pole / 2)
        const [x, z] = [ux * r + sx * off, uz * r + sz * off]
        if (!free(x, z, LAMP.head.length)) continue
        box(poles, bank.angle, x, LAMP.height / 2, z, LAMP.pole, LAMP.height, LAMP.pole)
        // The head leans over the paving.
        const lean = -side * (LAMP.head.length / 2 - LAMP.pole / 2)
        box(heads, bank.angle + Math.PI / 2, x + sx * lean, LAMP.height - LAMP.head.height / 2, z + sz * lean, LAMP.head.length, LAMP.head.height, LAMP.head.depth)
      }
      // Halfway to the next lamp: a bench on one side and a bin on the other, swapping sides each time.
      if (k === lamps.length - 1) return
      const r2 = (r + lamps[k + 1]) / 2
      const benchSide = k % 2 === 0 ? 1 : -1
      const benchOff = benchSide * (halfAt(r2) + FURNITURE_OFF + BENCH.depth / 2)
      const [bx, bz] = [ux * r2 + sx * benchOff, uz * r2 + sz * benchOff]
      if (free(bx, bz, BENCH.length / 2)) {
        box(benchSeats, bank.angle, bx, BENCH.seat / 2, bz, BENCH.length, BENCH.seat, BENCH.depth)
        // The back on the far side from the paving: the bench faces the walkway.
        const back = benchSide * (BENCH.depth / 2 - 0.04)
        box(benchBacks, bank.angle, bx + sx * back, BENCH.back / 2, bz + sz * back, BENCH.length, BENCH.back, 0.08)
      }
      const binOff = -benchSide * (halfAt(r2) + FURNITURE_OFF + BIN.size / 2)
      const [nx, nz] = [ux * r2 + sx * binOff, uz * r2 + sz * binOff]
      if (free(nx, nz, BIN.size)) box(bins, bank.angle, nx, BIN.height / 2, nz, BIN.size, BIN.height, BIN.size)
    })
  }
  const f = (a: number[]) => new Float32Array(a)
  return { poles: f(poles), heads: f(heads), benchSeats: f(benchSeats), benchBacks: f(benchBacks), bins: f(bins) }
}
