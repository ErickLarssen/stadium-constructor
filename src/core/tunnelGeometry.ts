// The dressing-room tunnel (túnel de vestiário, phase 13). Pure functions: no React, no three.js.
//
// The players come out from under the LOWER tier, in the middle of the main side (west). Like the
// vomitories, the tunnel is sunk INTO the stand (decision of the owner, 2026-12-07): nothing sticks
// out above the steps. The front rows lower than the tunnel roof are cut away down to the ground,
// a trench TUNNEL_TRENCH wide; its walls are the cut steps (with a railing on top) and at its back
// the dark mouth of the tunnel opens under the first row above it.
//
//   seen from the side                         seen from the field
//                    rows above __                seats │ rail    rail │ seats
//                          ___/ │               ────────┤              ├────────
//                     ___/      │ mouth (dark)          │ ┌──────────┐ │  <- trench walls:
//   ground ═══════════(rows cut)│                       │ │  mouth   │ │     the cut steps
//                                                       └─┴──────────┴─┘  <- ground (trench floor)
//
// The seats of the trench rows are dropped along the tunnel line (tunnelGap, used by capacity and
// seat drawing alike); the rows are NOT split, so their aisles stay lined up with the rows behind.
// If the stand starts high (a tall front wall), nothing is cut: the mouth is a door in that wall.
//
//   fixed       = only the trench and the mouth
//   retractable = plus a folding tube ("sanfona") from the front of the trench across the runoff,
//                 so the players are protected all the way to the pitch

import { block, type MeshData, type PlanPath, type PlanPoint, pointAtFraction, polylineLength, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { RowGap } from './seating'
import { type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { buildStepProfile, type StandCut } from './standGeometry'
import { rowRise } from './tierLayout'

/** Free width and height inside the tunnel. */
export const TUNNEL_WIDTH = 6
export const TUNNEL_HEIGHT = 2.8
/** Concrete over the tunnel (the first row above it is its roof), and the trench walls' share. */
export const TUNNEL_SLAB = 0.4
export const TUNNEL_WALL = 0.4
/** Width of the trench cut into the steps: the tunnel and a little room each side. */
export const TUNNEL_TRENCH = TUNNEL_WIDTH + 2 * TUNNEL_WALL
/** Railing on the trench walls. */
export const TUNNEL_RAIL_HEIGHT = 1
const RAIL_BAR = 0.06
/** Folding tube: length of one fold, and how much smaller every other fold is. */
export const TUBE_FOLD = 1.2
export const TUBE_FOLD_SCALE = 0.93
/** The tube stops this far from the field line (it never goes onto the pitch). */
export const TUBE_STOP = 1

/** The fields of a tier the tunnel depends on. */
export type TunnelTier = Pick<Tier, 'level' | 'rows' | 'rowDepth' | 'setback' | 'baseHeight' | 'riserHeight' | 'topRiserHeight' | 'rake' | 'tunnel'>

/** Whether the tunnel of this tier comes out of this section. */
export function isTunnelSection(tier: Pick<Tier, 'level' | 'tunnel'>, placement: SectionPlacement): boolean {
  if (!tier.tunnel || tier.level !== 0 || placement.kind !== 'side') return false
  return tier.tunnel.position === 'side' ? placement.side === 'west' : placement.side === 'north'
}

/** How many front rows are lower than the tunnel roof (they are cut into the trench). */
export function tunnelRows(tier: TunnelTier): number {
  let rows = 0
  while (rows < tier.rows && tier.baseHeight + rowRise(tier, rows) < TUNNEL_HEIGHT + TUNNEL_SLAB) rows++
  return rows
}

/** The width the tunnel takes in the rows: the trench. */
export function tunnelGapWidth(): number {
  return TUNNEL_TRENCH
}

/** Distance (from the field line) of the back of the trench: where the mouth opens. */
export function tunnelBack(tier: TunnelTier): number {
  return tier.setback + tunnelRows(tier) * tier.rowDepth
}

/**
 * The line of the tunnel in the section's plan (local frame): through the middle of the section,
 * square to the rows. On a side it is plan x = 0.
 */
function tunnelLine(): { a: PlanPoint; b: PlanPoint } {
  return { a: [0, 0], b: [0, 1] }
}

/** The seats the trench removes from a section, or undefined (no tunnel here, or the stand starts high enough). */
export function tunnelGap(tier: TunnelTier, placement: SectionPlacement): RowGap | undefined {
  if (!isTunnelSection(tier, placement)) return undefined
  if (tunnelRows(tier) === 0) return undefined
  return { from: -Infinity, to: tunnelBack(tier), width: TUNNEL_TRENCH, line: { ...tunnelLine(), half: TUNNEL_TRENCH / 2 } }
}

/** The trench the tunnel cuts into the steps of its section (for the stand concrete), or undefined. */
export function tunnelCut(tier: TunnelTier, placement: SectionPlacement): StandCut | undefined {
  if (!isTunnelSection(tier, placement) || tunnelRows(tier) === 0) return undefined
  return { from: -Infinity, to: tunnelBack(tier), floor: 0, halfWidth: TUNNEL_TRENCH / 2, holes: () => [0.5] }
}

export interface TunnelParts {
  /** The railing on the trench walls. */
  concrete: MeshData
  /** The dark mouth of the tunnel. */
  dark: MeshData
  /** The folding tube (retractable only; empty for a fixed tunnel). */
  tube: MeshData
}

/** The tunnel of a section along its plan path (local frame of the section). The tier must be resolved. */
export function buildTunnelParts(tier: TunnelTier, path: PlanPath): TunnelParts {
  const concrete = new TriangleBuilder()
  const dark = new TriangleBuilder()
  const tube = new TriangleBuilder()
  if (!tier.tunnel) return { concrete: concrete.build(), dark: dark.build(), tube: tube.build() }

  const rows = tunnelRows(tier)
  // With a trench, the mouth is at its back; without (a tall front wall), it is a door in that wall.
  const mouth = rows > 0 ? tunnelBack(tier) : tier.setback
  const front = tier.setback
  const half = TUNNEL_WIDTH / 2
  const trench = TUNNEL_TRENCH / 2

  // A point `s` meters from the middle of the section (along the row), `d` from the field line.
  const at = (s: number, d: number, y: number): Vec3 => {
    const points = path(d)
    const { point } = pointAtFraction(points, 0.5 + s / polylineLength(points))
    return [point[0], y, point[1]]
  }
  const box = (out: TriangleBuilder, s0: number, s1: number, d0: number, d1: number, y0: number, y1: number) =>
    block(out, [at(s0, d0, y0), at(s1, d0, y0), at(s1, d1, y0), at(s0, d1, y0), at(s0, d0, y1), at(s1, d0, y1), at(s1, d1, y1), at(s0, d1, y1)])

  // The dark mouth: a thin dark face just in front of the wall it opens in.
  box(dark, -half, half, mouth - 0.06, mouth - 0.02, 0, TUNNEL_HEIGHT)

  // Railing along both walls of the trench, on top of the cut steps.
  const steps = buildStepProfile(tier).slice(0, rows)
  for (const sign of [-1, 1]) {
    const s0 = sign * trench - (sign > 0 ? RAIL_BAR : 0)
    const s1 = s0 + RAIL_BAR
    for (const step of steps) {
      const top = step.y + TUNNEL_RAIL_HEIGHT
      box(concrete, s0, s1, step.dStart, step.dEnd, top - RAIL_BAR, top) // top bar
      box(concrete, s0, s1, step.dStart, step.dStart + RAIL_BAR, step.y, top) // post
    }
  }

  if (tier.tunnel.kind === 'retractable') {
    // Folding tube: half-ellipse arches from the front of the trench toward the field, every other fold a bit smaller.
    const end = Math.max(TUBE_STOP, 0)
    const folds = Math.max(0, Math.floor((front - end) / TUBE_FOLD))
    const segments = 12
    for (let k = 0; k < folds; k++) {
      const d1 = front - k * TUBE_FOLD
      const d0 = d1 - TUBE_FOLD
      const scale = k % 2 === 0 ? 1 : TUBE_FOLD_SCALE
      const w = half * scale
      const h = TUNNEL_HEIGHT * scale
      for (let i = 0; i < segments; i++) {
        const a0 = (Math.PI * i) / segments
        const a1 = (Math.PI * (i + 1)) / segments
        const am = (a0 + a1) / 2
        const p = (a: number, d: number) => at(-Math.cos(a) * w, d, Math.sin(a) * h)
        // Outward normal of the arch at the middle angle (in the section frame, s along x).
        const m = at(-Math.cos(am) * w, (d0 + d1) / 2, Math.sin(am) * h)
        const c = at(0, (d0 + d1) / 2, 0)
        const n: Vec3 = [m[0] - c[0], m[1] - c[1], m[2] - c[2]]
        const size = Math.hypot(n[0], n[1], n[2])
        const normal: Vec3 = [n[0] / size, n[1] / size, n[2] / size]
        tube.quad(p(a0, d0), p(a1, d0), p(a1, d1), p(a0, d1), normal)
        // The inside, dark (seen through the open end at the field).
        dark.quad(p(a0, d0), p(a1, d0), p(a1, d1), p(a0, d1), [-normal[0], -normal[1], -normal[2]])
      }
      // The step between a big and a small fold (a ring facing the field or the stand).
      if (k > 0) {
        const prev = (k - 1) % 2 === 0 ? 1 : TUBE_FOLD_SCALE
        const facing = prev > scale ? -1 : 1 // big fold behind: the ring is seen from the field (-d)
        for (let i = 0; i < segments; i++) {
          const a0 = (Math.PI * i) / segments
          const a1 = (Math.PI * (i + 1)) / segments
          const ring = (a: number, sc: number) => at(-Math.cos(a) * half * sc, d1, Math.sin(a) * TUNNEL_HEIGHT * sc)
          const n0 = at(0, d1 + facing, 0)
          const c = at(0, d1, 0)
          const normal: Vec3 = [n0[0] - c[0], 0, n0[2] - c[2]]
          const size = Math.hypot(normal[0], normal[2])
          tube.quad(ring(a0, prev), ring(a1, prev), ring(a1, scale), ring(a0, scale), [normal[0] / size, 0, normal[2] / size])
        }
      }
    }
  }
  return { concrete: concrete.build(), dark: dark.build(), tube: tube.build() }
}

/** The tunnel of a section (only the one it comes out of), in its local frame. */
export function buildSectionTunnelParts(
  placement: SectionPlacement,
  tier: TunnelTier,
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
): TunnelParts {
  return buildTunnelParts(tier, sectionPlan(placement, layout, field).path)
}
