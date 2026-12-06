// The dressing-room tunnel (túnel de vestiário, phase 13). Pure functions: no React, no three.js.
//
// The players come out from under the LOWER tier, in the middle of the main side (west) or
// behind a goal (north end). The tunnel is a concrete box going into the stand:
//
//   seen from the side            seen from the field
//        ___ steps ___             ┌──────────────┐  <- roof slab (TUNNEL_HEIGHT + TUNNEL_SLAB)
//   ┌──────┐/                      │ │  (dark)  │ │
//   │tunnel│                       │ │  mouth   │ │  <- side walls
//   └──────┘                       └─┘          └─┘
//
// It takes the FRONT rows of the stand that are lower than its roof (their seats are removed:
// tunnelGap, used by capacity and seat drawing alike, plus an aisle on each side). If the stand
// starts high (a tall front wall), no seat is removed: the tunnel is only a door in that wall.
//
//   fixed       = only the concrete mouth
//   retractable = plus a folding tube ("sanfona") from the mouth across the runoff, so the
//                 players are protected all the way to the pitch

import { AISLE_WIDTH } from './constants'
import { block, type MeshData, type PlanPath, pointAtFraction, polylineLength, TriangleBuilder, type Vec3 } from './meshBuilder'
import type { RowGap } from './seating'
import { type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { rowRise } from './tierLayout'

/** Free width and height inside the tunnel. */
export const TUNNEL_WIDTH = 6
export const TUNNEL_HEIGHT = 2.8
/** Thickness of the roof slab and of the side walls. */
export const TUNNEL_SLAB = 0.4
export const TUNNEL_WALL = 0.4
/** How far the concrete mouth sticks out of the front of the stand, toward the field. */
export const PORTAL_OUT = 1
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

/** How many front rows are lower than the tunnel roof (their seats are removed). */
export function tunnelRows(tier: TunnelTier): number {
  let rows = 0
  while (rows < tier.rows && tier.baseHeight + rowRise(tier, rows) < TUNNEL_HEIGHT + TUNNEL_SLAB) rows++
  return rows
}

/** The width the tunnel takes in the rows: tunnel, walls and an aisle on each side. */
export function tunnelGapWidth(): number {
  return TUNNEL_WIDTH + 2 * TUNNEL_WALL + 2 * AISLE_WIDTH
}

/** The seats the tunnel removes from a section, or undefined (no tunnel here, or the stand starts high enough). */
export function tunnelGap(tier: TunnelTier, placement: SectionPlacement): RowGap | undefined {
  if (!isTunnelSection(tier, placement)) return undefined
  const rows = tunnelRows(tier)
  if (rows === 0) return undefined
  return { from: -Infinity, to: tier.setback + rows * tier.rowDepth, width: tunnelGapWidth() }
}

export interface TunnelParts {
  /** Side walls and roof slab (concrete). */
  concrete: MeshData
  /** The dark inside of the tunnel, seen through the mouth. */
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

  const length = polylineLength(path(tier.setback))
  const front = tier.setback - PORTAL_OUT
  // Back to where the steps pass over the roof (at least a door's depth through the front wall).
  const back = tier.setback + Math.max(0.5, tunnelRows(tier) * tier.rowDepth)
  const top = TUNNEL_HEIGHT + TUNNEL_SLAB
  const half = TUNNEL_WIDTH / 2

  // A point `s` meters from the middle of the side (along the row), `d` from the field line.
  const at = (s: number, d: number, y: number): Vec3 => {
    const { point } = pointAtFraction(path(d), 0.5 + s / length)
    return [point[0], y, point[1]]
  }
  const box = (out: TriangleBuilder, s0: number, s1: number, d0: number, d1: number, y0: number, y1: number) =>
    block(out, [at(s0, d0, y0), at(s1, d0, y0), at(s1, d1, y0), at(s0, d1, y0), at(s0, d0, y1), at(s1, d0, y1), at(s1, d1, y1), at(s0, d1, y1)])

  box(concrete, -half - TUNNEL_WALL, -half, front, back, 0, top) // left wall
  box(concrete, half, half + TUNNEL_WALL, front, back, 0, top) // right wall
  box(concrete, -half, half, front, back, TUNNEL_HEIGHT, top) // roof slab
  box(dark, -half, half, front + 0.3, back, 0, TUNNEL_HEIGHT) // the dark inside (its front face is the opening)

  if (tier.tunnel.kind === 'retractable') {
    // Folding tube: half-ellipse arches from the mouth toward the field, every other fold a bit smaller.
    const end = Math.max(TUBE_STOP, 0)
    const folds = Math.max(0, Math.floor((front - end) / TUBE_FOLD))
    const steps = 12
    for (let k = 0; k < folds; k++) {
      const d1 = front - k * TUBE_FOLD
      const d0 = d1 - TUBE_FOLD
      const scale = k % 2 === 0 ? 1 : TUBE_FOLD_SCALE
      const w = half * scale
      const h = TUNNEL_HEIGHT * scale
      for (let i = 0; i < steps; i++) {
        const a0 = (Math.PI * i) / steps
        const a1 = (Math.PI * (i + 1)) / steps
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
        for (let i = 0; i < steps; i++) {
          const a0 = (Math.PI * i) / steps
          const a1 = (Math.PI * (i + 1)) / steps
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
