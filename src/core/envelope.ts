// The envelope (envoltória, phase 29): an outside shell with a shape of its own, apart from the
// stands (REFERENCIAS.md, section 6: a circle round a stadium that follows the rectangular field).
// Pure functions: no React, no three.js.
//
//   seen from above
//          . - ~ ~ - .
//       /   ┌───────┐   \   <- envelope: |x/a|^n + |z/b|^n = 1 (n = 2: circle or oval)
//      |    │ field │    |
//       \   └───────┘   /   <- stands, roof, exits, towers: all inside, `gap` meters from it
//          ' - _ _ - '
//
// Its size is never chosen: it is the smallest one (of its shape) that holds everything the stadium
// has on the outside plus the circulation gap. So it can never cut through the stadium.

import { placementBoxWall } from './boxWall'
import { rampCenter, RAMP_OUTER_RADIUS } from './exitRamps'
import { exitAnchors, TOWER_GAP, towerFootprint } from './exitStairs'
import { buildRetractableRoof } from './retractableRoof'
import { ALL_PLACEMENTS, BACK_WALL_THICKNESS, roofTopAt, stadiumRoofSpans } from './roofGeometry'
import { BACKSTAY_LENGTH, MAST_OFFSET } from './roofStructure'
import { samePlacement } from './screens'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { ENVELOPE_EXPONENT, type SectionPlacement, type StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { TOWER_RADIUS, towersBlocker } from './structureTowers'
import { OVAL_EXPONENT } from './superellipse'
import { resolveTiers, tierAt, tierBackEdge, tierTopHeight } from './tierLayout'

/** What the outside of the stadium depends on. */
export type EnvelopeSpec = Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'envelope' | 'exits' | 'towers'>

/** Thickness of the envelope wall (a look; the gap is measured to its inner face). */
export const ENVELOPE_THICKNESS = 0.4
/** One straight piece of wall every this many degrees. */
const STEP_DEGREES = 1.5
/** Extra room for the straight pieces, which cut a little inside the curve they follow. */
const CHORD_SLACK = 0.1
/** Directions in which the gap is added around each point. */
const GAP_DIRECTIONS = 16

export interface StandEdge {
  placement: SectionPlacement
  /** Distance from the field line to the outer wall there (stand, box wall or back of the roof). */
  d: number
  /** Highest point of that wall. */
  top: number
  /** Whether this piece has a roof. */
  roofed: boolean
}

/** The outer wall of the stands (and the back of the roof), one entry per built side or corner. */
export function standEdges(spec: Pick<StadiumSpec, 'tiers' | 'layout' | 'roof' | 'field'>): StandEdge[] {
  const layout = resolvePlanLayout(spec)
  const tiers = resolveTiers(spec.tiers)
  const spans = stadiumRoofSpans(tiers, spec.roof, layout)
  const edges: StandEdge[] = []
  for (const placement of ALL_PLACEMENTS) {
    const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement))).map((tier) => tierAt(tier, placement))
    if (built.length === 0) continue
    // A "paredão de camarotes" (phase 26): the skin wraps it.
    const wall = placementBoxWall(tiers, placement, layout)
    let d = Math.max(...built.map((tier) => tierBackEdge(tier)), wall?.to ?? 0)
    let top = Math.max(...built.map((tier) => tierTopHeight(tier)), wall?.top ?? 0)
    // With a roof, the skin goes up its back too.
    const span = spans.find((s) => samePlacement(s.placement, placement))?.span
    if (span) {
      d = Math.max(d, span.dBack + BACK_WALL_THICKNESS)
      top = Math.max(top, roofTopAt(span, spec.roof.style, span.dBack))
    }
    edges.push({ placement, d, top, roofed: span !== undefined })
  }
  return edges
}

/** Something the envelope must hold: a point of the ground and the room it takes around it (meters). */
export interface KeepInside {
  x: number
  z: number
  radius: number
}

/** Everything the envelope must hold (world coordinates). Empty without stands. */
export function keepInside(spec: EnvelopeSpec): KeepInside[] {
  const edges = standEdges(spec)
  if (edges.length === 0) return []
  const { field } = spec
  const layout = resolvePlanLayout(spec)
  const out: KeepInside[] = []
  const add = (x: number, z: number, radius = 0) => out.push({ x, z, radius })
  const addPath = (placement: SectionPlacement, d: number) => {
    const transform = sectionTransform(placement, field)
    for (const [px, pz] of sectionPlan(placement, layout, field).path(d)) {
      const [x, , z] = applyTransform(transform, [px, 0, pz])
      add(x, z)
    }
  }
  // The field with its runoff, and the first row all around (an athletics track is inside it), even
  // where no stand is built.
  for (const sx of [1, -1]) for (const sz of [1, -1]) add(sx * (field.length / 2 + field.runoff), sz * (field.width / 2 + field.runoff))
  const firstRow = resolveTiers(spec.tiers)[0]?.setback ?? 0
  for (const side of ['north', 'south', 'east', 'west'] as const) addPath({ kind: 'side', side }, firstRow)
  // The stands, the box walls and the roof; masts stand behind the roof, with a cable to the ground.
  for (const { placement, d, roofed } of edges) {
    addPath(placement, d)
    if (roofed && spec.roof.structure === 'masts') addPath(placement, d + MAST_OFFSET + BACKSTAY_LENGTH)
  }
  // Outside stairs or ramps, and the structural towers, at the four corners.
  if (spec.exits) {
    for (const anchor of exitAnchors(spec)) {
      if (spec.exits === 'ramps') {
        const [x, z] = rampCenter(anchor)
        add(x, z, RAMP_OUTER_RADIUS)
      } else {
        const { length, depth } = towerFootprint()
        const far = TOWER_GAP + depth
        for (const side of [1, -1]) add(anchor.x + anchor.ux * far - anchor.uz * side * (length / 2), anchor.z + anchor.uz * far + anchor.ux * side * (length / 2))
      }
    }
  }
  if (spec.towers && towersBlocker(spec) === null) {
    for (const anchor of exitAnchors(spec, 0)) {
      const [x, z] = rampCenter(anchor)
      add(x, z, TOWER_RADIUS)
    }
  }
  // The open panels of a retractable roof can stick out past the sides.
  if (spec.roof.retractable) {
    const parts = buildRetractableRoof(stadiumRoofSpans(resolveTiers(spec.tiers), spec.roof, layout), field, layout, spec.roof.style)
    if (parts) {
      let reachX = 0
      for (const { positions } of parts.panels) for (let i = 0; i < positions.length; i += 3) reachX = Math.max(reachX, Math.abs(positions[i]))
      for (const sx of [1, -1]) for (const sz of [1, -1]) add(sx * reachX, sz * parts.reachZ)
    }
  }
  return out
}

export interface Envelope {
  /** Half of its length (along X) and width (along Z), at the inner face of the wall. */
  a: number
  b: number
  /** 2 = circle or oval; bigger = closer to a rectangle. */
  exponent: number
  /** Height of the wall: the highest outer wall of the stadium, the same all around. */
  top: number
}

/** The envelope of a stadium (null without one, or with no stand to wrap). */
export function stadiumEnvelope(spec: EnvelopeSpec): Envelope | null {
  if (!spec.envelope) return null
  const inside = keepInside(spec)
  if (inside.length === 0) return null
  const { shape, gap } = spec.envelope
  const exponent = shape === 'superellipse' ? (spec.envelope.exponent ?? ENVELOPE_EXPONENT) : OVAL_EXPONENT.ellipse
  // Each point grows into a polygon around the circle of radius (its own room + the gap). The envelope
  // is convex: holding the corners of the polygon, it holds the whole circle.
  const points: [number, number][] = []
  for (const { x, z, radius } of inside) {
    const r = (radius + gap + CHORD_SLACK) / Math.cos(Math.PI / GAP_DIRECTIONS)
    for (let k = 0; k < GAP_DIRECTIONS; k++) {
      const angle = (2 * Math.PI * k) / GAP_DIRECTIONS
      points.push([Math.abs(x + r * Math.cos(angle)), Math.abs(z + r * Math.sin(angle))])
    }
  }
  // A circle has equal halves; the others keep the proportion of what they hold.
  const halfX = shape === 'circle' ? 1 : Math.max(...points.map(([x]) => x))
  const halfZ = shape === 'circle' ? 1 : Math.max(...points.map(([, z]) => z))
  const scale = Math.max(...points.map(([x, z]) => ((x / halfX) ** exponent + (z / halfZ) ** exponent) ** (1 / exponent)))
  return { a: halfX * scale, b: halfZ * scale, exponent, top: Math.max(...standEdges(spec).map((edge) => edge.top)) }
}

/** The point of the envelope in the direction `angle` (from +X toward +Z), `offset` meters outside its inner face. */
export function envelopePoint(envelope: Envelope, angle: number, offset = 0): [number, number] {
  const a = envelope.a + offset
  const b = envelope.b + offset
  const c = Math.cos(angle)
  const s = Math.sin(angle)
  const r = (Math.abs(c / a) ** envelope.exponent + Math.abs(s / b) ** envelope.exponent) ** (-1 / envelope.exponent)
  return [r * c, r * s]
}

/** How far the envelope goes from the center of the field (its outer face). */
export function envelopeReach(envelope: Envelope): number {
  let reach = 0
  for (let degrees = 0; degrees <= 90; degrees++) reach = Math.max(reach, Math.hypot(...envelopePoint(envelope, (degrees * Math.PI) / 180, ENVELOPE_THICKNESS)))
  return reach
}

/**
 * The envelope split into the same eight pieces as the stands: a side is the part facing the field
 * (between the lines of its edges), a corner is the rest. Each piece ends at the angle where the one
 * before it started, so there is no gap. Inside a piece the angles go down, the same way round as the
 * outline of the stands: the pieces of the facade styles (cushions, bars) would come out mirrored, and
 * the graphics card would hide their front, the other way round.
 */
export function envelopeSections(envelope: Envelope, field: Pick<StadiumSpec['field'], 'length' | 'width'>): { placement: SectionPlacement; angles: number[] }[] {
  const { a, b, exponent } = envelope
  const across = (half: number, other: number, at: number) => other * Math.max(0, 1 - (at / half) ** exponent) ** (1 / exponent)
  // Where the line of the touchline and the goal line meet the envelope, in the first quarter.
  const end = Math.atan2(field.width / 2, across(b, a, field.width / 2))
  const side = Math.atan2(across(a, b, field.length / 2), field.length / 2)
  const { PI } = Math
  const pieces: [SectionPlacement, number, number][] = [
    [{ kind: 'side', side: 'north' }, -end, end],
    [{ kind: 'corner', corner: 'ne' }, end, side],
    [{ kind: 'side', side: 'east' }, side, PI - side],
    [{ kind: 'corner', corner: 'se' }, PI - side, PI - end],
    [{ kind: 'side', side: 'south' }, PI - end, PI + end],
    [{ kind: 'corner', corner: 'sw' }, PI + end, PI + side],
    [{ kind: 'side', side: 'west' }, PI + side, 2 * PI - side],
    [{ kind: 'corner', corner: 'nw' }, 2 * PI - side, 2 * PI - end],
  ]
  return pieces.map(([placement, from, to]) => {
    const steps = Math.max(1, Math.ceil(((to - from) * 180) / PI / STEP_DEGREES))
    return { placement, angles: Array.from({ length: steps + 1 }, (_, i) => to - ((to - from) * i) / steps) }
  })
}
