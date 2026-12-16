// Video screens (telões, phase 15). Pure functions: no React, no three.js.
// This file says WHERE the screens go, how big they are and what holds them up; the scene
// draws their picture (score, stadium name, crest) on a texture made by the browser.
//
// Behind the goals (step 1), one screen per end, facing the field:
//
//   no roof: on a steel frame        roof over the end: hung under      no stand behind the goal:
//   on top of the stand              the roof, where it has room         on a frame on the ground
//        ┌──────┐                      ════════════╗ roof                    ┌──────┐
//        │screen│                        │ │ cables                           │screen│
//        └┬────┬┘                      ┌──────┐                               └┬────┬┘
//      ___│____│ <- back of stand      │screen│  ___                           │    │
//   __/                                └──────┘_/                            ──┴────┴── ground
//
// The screens are 16:9. Under a roof a screen may be made smaller to fit (same shape).

import { type MeshData, pointAtFraction, TriangleBuilder, type Vec3 } from './meshBuilder'
import { placementBoxWall } from './boxWall'
import { buildBandPanels, type StripPanel } from './tierStrips'
import { roofLook } from './catalog/roofs'
import { ALL_PLACEMENTS, roofUnderside, stadiumRoofSpans } from './roofGeometry'
import { middleAngle, moveMesh, roofWarp } from './roofShape'
import { isSectionBuilt, type PlanLayout, resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { Corner, SectionPlacement, StadiumSpec } from './spec'
import { applyTransform, buildStepProfile, sectionTransform } from './standGeometry'
import { type ResolvedTier, resolveTiers, SEATED_EYE_HEIGHT, tierBackEdge, tierTopHeight, tierAt } from './tierLayout'

export type ScreenSize = NonNullable<StadiumSpec['screens']>['size']
export type ScreenContent = NonNullable<StadiumSpec['screens']>['content']
export type ScreenPosition = NonNullable<StadiumSpec['screens']>['positions'][number]

/** Width of each size (the height is 9/16 of it). */
export const SCREEN_WIDTHS: Record<ScreenSize, number> = { small: 12, medium: 20, large: 30 }
export const SCREEN_ASPECT = 16 / 9
/** A screen squeezed under a roof is never shorter than this (otherwise that end has none). */
export const MIN_SCREEN_HEIGHT = 3
/** Free height kept between the seats and the bottom of a hanging screen. */
export const HEADROOM = 2.5
/** Gap between the roof underside and the top of a hanging screen (the cables). */
const CABLE_GAP = 0.8
/** The screen stands this high above the top of the stand, or of the ground (its frame). */
const FRAME_LIFT = 1.5
const GROUND_LIFT = 3
/** Depth of the box behind the picture, and thickness of the steel. */
export const CASE_DEPTH = 0.6
const STEEL = 0.3
const CABLE = 0.12
/** LED: the picture changes every this many seconds when the content is "alternando". */
export const SCREEN_ROTATE_SECONDS = 8

export function screenDimensions(size: ScreenSize): { width: number; height: number } {
  const width = SCREEN_WIDTHS[size]
  return { width, height: width / SCREEN_ASPECT }
}

/** One screen: center of the picture (world), the direction it faces (unit, toward the field), its size, and how it is held. */
export interface ScreenSlot {
  x: number
  y: number
  z: number
  /** Turn around Y so a plane facing +Z faces the field. */
  rotationY: number
  width: number
  height: number
  mount: 'stand' | 'roof' | 'ground' | 'center'
}

export interface ScreenLayout {
  slots: ScreenSlot[]
  /** Case behind every picture, frames, posts and cables: unit-box matrices (world). */
  steel: Float32Array
  /** Sections that have no room for a screen (under a roof too low). */
  missing: number
}

type ScreensSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'screens'>

/** Height of the stand surface at distance d of a side (the highest tier there), or 0. */
export function standHeightAt(tiers: readonly ResolvedTier[], d: number): number {
  let height = 0
  for (const tier of tiers) {
    for (const step of buildStepProfile(tier)) if (d >= step.dStart && d < step.dEnd) height = Math.max(height, step.y)
  }
  return height
}

/** How far in front of its field line a section looks: to the far end (or the far side) of the field. */
export function farTarget(placement: SectionPlacement, field: Pick<StadiumSpec['field'], 'length' | 'width'>): number {
  if (placement.kind === 'corner') return Math.hypot(field.length, field.width)
  return placement.side === 'north' || placement.side === 'south' ? field.length : field.width
}

/**
 * The eyes of every row of these tiers in a section ([d, y]): over the middle of the row,
 * SEATED_EYE_HEIGHT above its step (REFERENCIAS.md §1, as in the view map).
 */
export function sectionEyes(tiers: readonly ResolvedTier[]): [number, number][] {
  return tiers.flatMap((tier) => buildStepProfile(tier).map((step): [number, number] => [(step.dStart + step.dEnd) / 2, step.y + SEATED_EYE_HEIGHT]))
}

/**
 * The highest line of sight at d (owner's request, 2026-12-15): from every eye behind d to the far
 * end of the field, on the ground `far` meters in front of the field line. A screen whose bottom is
 * above it hides the field from nobody. -Infinity with nobody behind.
 */
export function sightlineAt(eyes: readonly [number, number][], d: number, far: number): number {
  let height = Number.NEGATIVE_INFINITY
  for (const [de, ye] of eyes) if (de > d) height = Math.max(height, (ye * (d + far)) / (de + far))
  return height
}

/** Height of a profile (points [d, y], d growing) at d. */
export function profileAt(points: readonly [number, number][], d: number): number {
  for (let i = 1; i < points.length; i++) {
    const [d0, y0] = points[i - 1]
    const [d1, y1] = points[i]
    if (d <= d1 || i === points.length - 1) return y0 + ((y1 - y0) * Math.min(1, Math.max(0, d - d0))) / Math.max(1e-9, d1 - d0)
  }
  return points[0]?.[1] ?? 0
}

/** Same section (side or corner)? */
export function samePlacement(a: SectionPlacement, b: SectionPlacement): boolean {
  return a.kind === 'side' ? b.kind === 'side' && a.side === b.side : b.kind === 'corner' && a.corner === b.corner
}

/** Turn of a plane (facing +Z) so it faces the center of the field from (x, z). */
function facingCenter(x: number, z: number): number {
  return Math.atan2(-x, -z)
}

/** Sign of x and z of each corner (north = +x, east = +z; see sideTransform). */
const CORNER_SIGNS: Record<Corner, [number, number]> = { ne: [1, 1], nw: [1, -1], sw: [-1, -1], se: [-1, 1] }

/**
 * The screen of one section (an end or a corner), in world coordinates, or "missing" when a
 * roof leaves no room. Over the middle of the section: on a frame atop the stand, hung under
 * the roof, or, without stands, on a frame on the ground.
 */
function sectionSlot(
  spec: ScreensSpec,
  placement: SectionPlacement,
  full: { width: number; height: number },
  context: { layout: PlanLayout; tiers: ResolvedTier[]; spans: ReturnType<typeof stadiumRoofSpans> },
): ScreenSlot | 'missing' {
  const { layout, tiers, spans } = context
  const transform = sectionTransform(placement, spec.field)
  const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement))).map((tier) => tierAt(tier, placement))
  const slot = (x: number, z: number, y: number, width: number, height: number, mount: ScreenSlot['mount']): ScreenSlot => ({
    x,
    y,
    z,
    rotationY: facingCenter(x, z),
    width,
    height,
    mount,
  })
  if (built.length === 0) {
    if (placement.kind === 'corner') {
      // Empty corner: on the diagonal past the field corner, far enough out that the screen
      // stays clear of the stands along both lines.
      const [sx, sz] = CORNER_SIGNS[placement.corner]
      const out = (full.width / 2 + 3) / Math.SQRT2
      const x = sx * (spec.field.length / 2 + out)
      const z = sz * (spec.field.width / 2 + out)
      return slot(x, z, GROUND_LIFT + full.height / 2, full.width, full.height, 'ground')
    }
    // No stand behind the goal: a little behind the end of the runoff.
    const [px, pz] = pointAtFraction(sectionPlan(placement, layout, spec.field).path(spec.field.runoff + 2), 0.5).point
    const [x, , z] = applyTransform(transform, [px, 0, pz])
    return slot(x, z, GROUND_LIFT + full.height / 2, full.width, full.height, 'ground')
  }
  // The middle of the section at distance d (the plan may be a curve or an L).
  const plan = sectionPlan(placement, layout, spec.field)
  const at = (d: number) => {
    const [px, pz] = pointAtFraction(plan.path(d), 0.5).point
    const [x, , z] = applyTransform(transform, [px, 0, pz])
    return [x, z] as const
  }
  const span = spans.find((s) => samePlacement(s.placement, placement))?.span
  if (!span) {
    // A "paredão de camarotes" (phase 26): the screen stands on its roof.
    const wall = placementBoxWall(resolveTiers(spec.tiers), placement, resolvePlanLayout(spec))
    const back = Math.max(...built.map(tierBackEdge), wall?.to ?? 0)
    const top = Math.max(...built.map(tierTopHeight), wall?.top ?? 0)
    const [x, z] = at(back - CASE_DEPTH)
    return slot(x, z, top + FRAME_LIFT + full.height / 2, full.width, full.height, 'stand')
  }
  // Under the roof: the spot with the most room between the seats (and the lines of sight of
  // the rows behind) and the roof. With roof points (phase 30): where the roof still is, and as high as it is there.
  const here = roofWarp(spec)?.over(span).spanAt(middleAngle(placement, layout, spec.field, span.dFront)) ?? span
  const front = Math.max(span.dFront, here.dFront)
  const up = here.heightBack - span.heightBack
  const underside = roofUnderside(span, roofLook(spec.roof)).map(([d, y]) => [d, y + up]) as [number, number][]
  const eyes = sectionEyes(built)
  const far = farTarget(placement, spec.field)
  let best = { d: 0, room: -Infinity, top: 0 }
  for (let d = front + 1; d <= span.dBack - 1; d += 0.5) {
    const top = profileAt(underside, d) - CABLE_GAP
    // The back of its case is where the lines of sight are highest.
    const floor = Math.max(standHeightAt(built, d) + HEADROOM, sightlineAt(eyes, d + CASE_DEPTH, far))
    const room = top - floor
    if (room > best.room) best = { d, room, top }
  }
  const height = Math.min(full.height, best.room)
  if (height >= MIN_SCREEN_HEIGHT) {
    const [x, z] = at(best.d)
    return slot(x, z, best.top - height / 2, height * SCREEN_ASPECT, height, 'roof')
  }
  // No room under the roof that hides nothing (owner's choice, 2026-12-15): on a frame over the
  // back of the stand, behind the last row, as far up as the roof lets it.
  const back = Math.max(...built.map(tierBackEdge))
  const standTop = Math.max(...built.map(tierTopHeight))
  const d = back - CASE_DEPTH
  const roofAt = d <= span.dBack ? profileAt(underside, d) - CABLE_GAP : Number.POSITIVE_INFINITY
  const backHeight = Math.min(full.height, roofAt - standTop - FRAME_LIFT)
  if (backHeight < MIN_SCREEN_HEIGHT) return 'missing'
  const [x, z] = at(d)
  return slot(x, z, standTop + FRAME_LIFT + backHeight / 2, backHeight * SCREEN_ASPECT, backHeight, 'stand')
}

/** Free height kept under the center screen (balls, cameras on wires). */
export const CENTER_CLEARANCE = 20
const SIDES = ['north', 'east', 'south', 'west'] as const

/** Why the center screen can not hang: no roof on every side, or a retractable roof (its panels pass over it). */
export function centerScreenBlocker(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof'>): 'retractable' | 'roof' | null {
  if (spec.roof.retractable) return 'retractable'
  const layout = resolvePlanLayout(spec)
  const spans = stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout)
  const covered = SIDES.every((side) => spans.some((s) => s.placement.kind === 'side' && s.placement.side === side))
  return covered ? null : 'roof'
}

/** Where the cables of the center screen reach the roof: the middle of the front edge of each side (world). */
function roofAnchors(spec: ScreensSpec, context: { layout: PlanLayout; spans: ReturnType<typeof stadiumRoofSpans> }) {
  const warp = roofWarp(spec)
  return SIDES.map((side) => {
    const placement = { kind: 'side' as const, side }
    const span = context.spans.find((s) => samePlacement(s.placement, placement))!.span
    const [px, pz] = pointAtFraction(sectionPlan(placement, context.layout, spec.field).path(span.dFront), 0.5).point
    const [x, , z] = applyTransform(sectionTransform(placement, spec.field), [px, 0, pz])
    const edge: Vec3 = [x, roofUnderside(span, roofLook(spec.roof))[0][1], z]
    const at = warp ? warp.over(span).move(edge) : edge
    return { x: at[0], z: at[2], y: at[1] }
  })
}

/**
 * The center screen: a box with a screen on each of its 4 faces, over the middle of the field,
 * its top a little under the lowest front edge of the roof (the cables go from its top to those
 * edges). Made smaller if needed to keep CENTER_CLEARANCE free under it.
 */
function centerSlots(
  spec: ScreensSpec,
  full: { width: number; height: number },
  context: { layout: PlanLayout; spans: ReturnType<typeof stadiumRoofSpans> },
): { slots: ScreenSlot[]; cables: [number, number, number, number, number, number][] } | 'missing' {
  if (centerScreenBlocker(spec)) return 'missing'
  const anchors = roofAnchors(spec, context)
  const top = Math.min(...anchors.map((a) => a.y)) - 2
  const height = Math.min(full.height, top - CENTER_CLEARANCE)
  if (height < MIN_SCREEN_HEIGHT) return 'missing'
  const width = height * SCREEN_ASPECT
  const y = top - height / 2
  const half = width / 2 + 0.25
  const slots: ScreenSlot[] = [
    [1, 0],
    [0, 1],
    [-1, 0],
    [0, -1],
  ].map(([nx, nz]) => ({ x: nx * half, y, z: nz * half, rotationY: Math.atan2(nx, nz), width, height, mount: 'center' }))
  // Two cables from the top of each face to the front of the roof on that side.
  const cables: [number, number, number, number, number, number][] = []
  anchors.forEach((anchor) => {
    const length = Math.hypot(anchor.x, anchor.z)
    const [ox, oz] = [anchor.x / length, anchor.z / length]
    const [tx, tz] = [-oz, ox]
    for (const s of [-width / 3, width / 3]) {
      cables.push([ox * (width / 2) + tx * s, top + 0.2, oz * (width / 2) + tz * s, anchor.x + tx * s, anchor.y, anchor.z + tz * s])
    }
  })
  return { slots, cables }
}

/** The sections that get a screen for each position. */
const POSITION_PLACEMENTS: Record<Exclude<ScreenPosition, 'center' | 'ring' | 'halo'>, SectionPlacement[]> = {
  ends: [
    { kind: 'side', side: 'north' },
    { kind: 'side', side: 'south' },
  ],
  corners: (['ne', 'nw', 'sw', 'se'] as const).map((corner) => ({ kind: 'corner' as const, corner })),
}

/** Writes a unit-box matrix: `width` along the screen, `height` up, `depth` toward the back; turned by θ. */
function writeBox(out: number[], theta: number, x: number, y: number, z: number, width: number, height: number, depth: number) {
  const cos = Math.cos(theta)
  const sin = Math.sin(theta)
  out.push(cos * width, 0, -sin * width, 0, 0, height, 0, 0, sin * depth, 0, cos * depth, 0, x, y, z, 1)
}

/** A thin bar (a cable) between two points: a unit box stretched from p to q. */
function writeBar(out: number[], p: [number, number, number], q: [number, number, number]) {
  const [dx, dy, dz] = [q[0] - p[0], q[1] - p[1], q[2] - p[2]]
  const flat = Math.hypot(dx, dz) || 1
  // Columns: along the bar, then two short sides square to it (one level, one roughly up).
  const side = [(-dz / flat) * CABLE, 0, (dx / flat) * CABLE]
  out.push(side[0], side[1], side[2], 0, dx, dy, dz, 0, 0, CABLE, 0, 0, (p[0] + q[0]) / 2, (p[1] + q[1]) / 2, (p[2] + q[2]) / 2, 1)
}

/** The case, frame and supports of one screen. */
function writeSteel(slot: ScreenSlot, out: number[]) {
  const theta = slot.rotationY
  // Local axes of the screen: along (cos, -sin), back = away from the field = -(sin, cos).
  const along = [Math.cos(theta), -Math.sin(theta)]
  const back = [-Math.sin(theta), -Math.cos(theta)]
  const at = (a: number, b: number): [number, number] => [slot.x + along[0] * a + back[0] * b, slot.z + along[1] * a + back[1] * b]
  const [cx, cz] = at(0, CASE_DEPTH / 2 + 0.02)
  writeBox(out, theta, cx, slot.y, cz, slot.width + 0.4, slot.height + 0.4, CASE_DEPTH)
  const bottom = slot.y - slot.height / 2 - 0.2
  const top = slot.y + slot.height / 2 + 0.2
  for (const a of [-slot.width / 3, slot.width / 3]) {
    if (slot.mount === 'roof') {
      // Cables up to the roof.
      const [x, z] = at(a, CASE_DEPTH / 2)
      const roofY = top + CABLE_GAP
      writeBox(out, theta, x, (top + roofY) / 2, z, CABLE, roofY - top, CABLE)
    } else {
      // Posts under the screen, down to the stand top (or the ground), behind the case.
      const floor = slot.mount === 'ground' ? 0 : bottom - FRAME_LIFT
      const [x, z] = at(a, CASE_DEPTH + STEEL / 2)
      writeBox(out, theta, x, (floor + top) / 2, z, STEEL, top - floor, STEEL)
    }
  }
}

/** Every screen of the stadium (none without spec.screens). */
export function screenLayout(spec: ScreensSpec): ScreenLayout {
  const screens = spec.screens
  if (!screens) return { slots: [], steel: new Float32Array(0), missing: 0 }
  const slots: ScreenSlot[] = []
  let missing = 0
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const context = { layout, tiers, spans: stadiumRoofSpans(tiers, spec.roof, layout) }
  const full = screenDimensions(screens.size)
  const steel: number[] = []
  for (const position of screens.positions) {
    // The LED ring is a band, not a screen (ringLayout).
    // The halo is a band too (halo.ts).
    if (position === 'ring' || position === 'halo') continue
    if (position === 'center') {
      const center = centerSlots(spec, full, context)
      if (center === 'missing') {
        missing++
        continue
      }
      slots.push(...center.slots)
      // One closed box behind the four screens, and the cables.
      const { width, height, y } = center.slots[0]
      writeBox(steel, 0, 0, y, 0, width + 0.4, height + 0.4, width + 0.4)
      for (const [x0, y0, z0, x1, y1, z1] of center.cables) writeBar(steel, [x0, y0, z0], [x1, y1, z1])
      continue
    }
    for (const placement of POSITION_PLACEMENTS[position]) {
      const slot = sectionSlot(spec, placement, full, context)
      if (slot === 'missing') missing++
      else {
        slots.push(slot)
        writeSteel(slot, steel)
      }
    }
  }
  return { slots, steel: new Float32Array(steel), missing }
}

/** The club's short name on the scoreboard: the initials of its words (up to 3), or "CASA". */
export function clubAbbreviation(name: string): string {
  const skip = new Set(['de', 'da', 'do', 'das', 'dos', 'e'])
  const words = name
    .split(/\s+/)
    .map((w) => w.normalize('NFD').replace(/[^A-Za-z0-9]/g, ''))
    .filter((w) => w.length > 0 && !skip.has(w.toLowerCase()))
  if (words.length === 0) return 'CASA'
  if (words.length === 1) return words[0].slice(0, 3).toUpperCase()
  return words
    .slice(0, 3)
    .map((w) => w[0])
    .join('')
    .toUpperCase()
}

/** The game clock: mm:ss, from the seconds since the page opened (it starts again after 90 minutes). */
export function formatClock(seconds: number): string {
  const total = Math.floor(seconds) % (90 * 60)
  const m = Math.floor(total / 60)
  const s = total % 60
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
}

/** What a screen shows at a moment: the chosen content, or for "rotate" each one in turn. */
export function screenPage(content: ScreenContent, seconds: number): Exclude<ScreenContent, 'rotate'> {
  if (content !== 'rotate') return content
  const pages = ['score', 'name', 'crest'] as const
  return pages[Math.floor(seconds / SCREEN_ROTATE_SECONDS) % pages.length]
}

/** The screens a stadium gets when the first position is turned on (the position is added then). */
export const DEFAULT_SCREENS: Omit<NonNullable<StadiumSpec['screens']>, 'positions'> & { positions: ScreenPosition[] } = {
  positions: [],
  size: 'medium',
  content: 'rotate',
}

/** The 360° LED ring: height of the band and the shape of its panels (length / height). */
export const RING_HEIGHT = 1.5
export const RING_PANEL_ASPECT = 8
/** The band stands this far in front of the roof edge (so it is not hidden in it). */
const RING_OUT = 0.05

/** The LED ring in world coordinates: the picture side (facing the field) and the plain back. */
export interface RingMesh {
  panels: StripPanel[]
  /** The back of every panel (same corners, facing out), drawn dark. */
  backs: MeshData
}

/**
 * The 360° LED ring: a band all around the stadium, facing the field. In every section with a
 * roof, it hangs from the front edge of the roof; without a roof, it stands on top of the back
 * of the outermost tier, like a low wall.
 */
export function ringLayout(spec: ScreensSpec): RingMesh {
  const backs = new TriangleBuilder()
  const panels: StripPanel[] = []
  if (!spec.screens?.positions.includes('ring')) return { panels, backs: backs.build() }
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const spans = stadiumRoofSpans(tiers, spec.roof, layout)
  const warp = roofWarp(spec)
  for (const placement of ALL_PLACEMENTS) {
    const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement))).map((tier) => tierAt(tier, placement))
    if (built.length === 0) continue
    const span = spans.find((s) => samePlacement(s.placement, placement))?.span
    let band: { d: number; bottom: number; top: number }
    if (span) {
      const top = roofUnderside(span, roofLook(spec.roof))[0][1] - 0.05
      band = { d: span.dFront - RING_OUT, bottom: top - RING_HEIGHT, top }
    } else {
      const outer = built.reduce((a, b) => (tierBackEdge(b) > tierBackEdge(a) ? b : a))
      // A "paredão de camarotes" (phase 26): the ring runs along the top of its front.
      const wall = placementBoxWall(tiers, placement, layout)
      const bottom = Math.max(tierTopHeight(outer), wall?.top ?? 0) + 0.1
      band = { d: (wall ? wall.from : tierBackEdge(outer)) - 0.1, bottom, top: bottom + RING_HEIGHT }
    }
    const transform = sectionTransform(placement, spec.field)
    const plan = sectionPlan(placement, layout, spec.field)
    for (const panel of buildBandPanels(plan.path, band, RING_PANEL_ASPECT)) {
      let positions: Float32Array = new Float32Array(panel.positions.length)
      let normals: Float32Array = new Float32Array(panel.normals.length)
      for (let i = 0; i < panel.positions.length; i += 3) {
        const p = applyTransform(transform, [panel.positions[i], panel.positions[i + 1], panel.positions[i + 2]])
        positions.set(p, i)
        const n = applyTransform({ ...transform, position: [0, 0, 0] }, [panel.normals[i], panel.normals[i + 1], panel.normals[i + 2]])
        normals.set(n, i)
      }
      // On a roof with points (phase 30) the ring follows its front edge.
      if (span && warp) ({ positions, normals } = moveMesh({ positions, normals }, warp.over(span).move))
      panels.push({ positions, normals, uvs: panel.uvs })
      // The back: the same triangles turned the other way.
      for (let i = 0; i < positions.length; i += 9) {
        const corner = (k: number): Vec3 => [positions[i + k * 3], positions[i + k * 3 + 1], positions[i + k * 3 + 2]]
        backs.triangle(corner(0), corner(2), corner(1), [-normals[i], -normals[i + 1], -normals[i + 2]])
      }
    }
  }
  return { panels, backs: backs.build() }
}
