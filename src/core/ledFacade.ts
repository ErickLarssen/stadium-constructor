// LED facade (phase 16, step 4): a skin of LEDs on the outside wall of the stadium and the back
// of the roof, in the club colors. Here only its shape (pure functions, no React, no three.js);
// the pattern and its animation are drawn by the graphics card (scene/ledFacadeMaterial.ts), so
// nothing is redrawn frame by frame. Phase 17 can put the same material on its new facades.
//
//   seen from the side (one section)
//        ┌─┐ <- back of the roof (when there is one)
//        │ ║ <- LED skin, FACADE_OFFSET outside the wall, from the ground to the top
//   stand│ ║
//   ─────┘ ║
//
// Every vertex carries `height`: 0 at the bottom of the skin, 1 at its top (for the patterns
// that change with height). The position along the stadium comes from the angle around the
// center of the field, computed by the material.

import { cross, type MeshData, TriangleBuilder, type Vec3 } from './meshBuilder'
import { BACK_WALL_THICKNESS, ALL_PLACEMENTS, roofTopAt, stadiumRoofSpans } from './roofGeometry'
import { samePlacement } from './screens'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from './sectionPlan'
import type { StadiumSpec } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { resolveTiers, tierBackEdge, tierTopHeight } from './tierLayout'

/** How far outside the wall the skin is (so it never fights with the wall). */
export const FACADE_OFFSET = 0.08
/** The skin starts this high (a dark plinth under it). */
export const FACADE_BOTTOM = 0.3

export interface FacadeMesh extends MeshData {
  /** 0 at the bottom of the skin, 1 at its top, one per vertex. */
  heights: Float32Array
}

/** The LED skin of a stadium (empty when the facade is off). World coordinates. */
export function buildLedFacade(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'lighting'>): FacadeMesh {
  const positions: number[] = []
  const normals: number[] = []
  const heights: number[] = []
  if (spec.lighting?.facade) {
    const layout = resolvePlanLayout(spec)
    const tiers = resolveTiers(spec.tiers)
    const spans = stadiumRoofSpans(tiers, spec.roof, layout)
    for (const placement of ALL_PLACEMENTS) {
      const built = tiers.filter((tier) => tier.sections.some((s) => isSectionBuilt(s, layout) && samePlacement(s.placement, placement)))
      if (built.length === 0) continue
      const outer = built.reduce((a, b) => (tierBackEdge(b) > tierBackEdge(a) ? b : a))
      let d = tierBackEdge(outer)
      let top = Math.max(...built.map((tier) => tierTopHeight(tier)))
      // With a roof, the skin goes up its back too.
      const span = spans.find((s) => samePlacement(s.placement, placement))?.span
      if (span) {
        d = Math.max(d, span.dBack + BACK_WALL_THICKNESS)
        top = Math.max(top, roofTopAt(span, spec.roof.style, span.dBack))
      }
      d += FACADE_OFFSET
      if (top <= FACADE_BOTTOM + 0.5) continue
      const transform = sectionTransform(placement, spec.field)
      const plan = sectionPlan(placement, layout, spec.field)
      const path = plan.path(d)
      const out = plan.path(d + 1)
      const world = (p: [number, number], y: number): Vec3 => applyTransform(transform, [p[0], y, p[1]])
      const section = new TriangleBuilder()
      for (let i = 0; i < path.length - 1; i++) {
        // Outward: from the skin toward the path one meter farther out.
        const a = world(path[i], 0)
        const b = world(path[i + 1], 0)
        const o = world(out[i], 0)
        const along: Vec3 = [b[0] - a[0], 0, b[2] - a[2]]
        let normal = cross(along, [0, 1, 0])
        if (normal[0] * (o[0] - a[0]) + normal[2] * (o[2] - a[2]) < 0) normal = [-normal[0], 0, -normal[2]]
        const length = Math.hypot(normal[0], normal[2])
        if (length < 1e-9) continue
        normal = [normal[0] / length, 0, normal[2] / length]
        section.quad(world(path[i], FACADE_BOTTOM), world(path[i + 1], FACADE_BOTTOM), world(path[i + 1], top), world(path[i], top), normal)
      }
      const mesh = section.build()
      positions.push(...mesh.positions)
      normals.push(...mesh.normals)
      for (let i = 1; i < mesh.positions.length; i += 3) heights.push((mesh.positions[i] - FACADE_BOTTOM) / (top - FACADE_BOTTOM))
    }
  }
  return { positions: new Float32Array(positions), normals: new Float32Array(normals), heights: new Float32Array(heights) }
}

export type LedPattern = NonNullable<NonNullable<StadiumSpec['lighting']>['facade']>['pattern']

/** Number of stripes and of waves around the stadium, and their speeds (turns per second). */
export const STRIPES = 24
export const STRIPE_SPEED = 0.02
export const WAVES = 3
export const WAVE_SPEED = 0.3
/** Pulse: how fast (cycles per second) and how dim it gets at its lowest. */
export const PULSE_RATE = 0.4
export const PULSE_LOW = 0.25
/** Brightness by day (discreet) and at night. */
export const DAY_GLOW = 0.4
export const NIGHT_GLOW = 1

/**
 * The pattern at one point of the skin: `mix` (0 = primary color, 1 = secondary) and `brightness`.
 * `around` goes 0..1 around the stadium, `height` 0..1 up the skin, `seconds` is the time.
 * The material (scene/ledFacadeMaterial.ts) does exactly this on the graphics card.
 */
export function ledPatternAt(pattern: LedPattern, around: number, height: number, seconds: number): { mix: number; brightness: number } {
  const fract = (x: number) => x - Math.floor(x)
  switch (pattern) {
    case 'solid':
      return { mix: 0, brightness: 1 }
    case 'gradient':
      return { mix: height, brightness: 1 }
    case 'stripes':
      return { mix: fract((around - seconds * STRIPE_SPEED) * STRIPES) < 0.5 ? 0 : 1, brightness: 1 }
    case 'pulse':
      return { mix: 0, brightness: PULSE_LOW + (1 - PULSE_LOW) * (0.5 + 0.5 * Math.cos(2 * Math.PI * PULSE_RATE * seconds)) }
    case 'waves':
      return { mix: 0.5 + 0.5 * Math.sin(2 * Math.PI * (around * WAVES + height * 0.5 - seconds * WAVE_SPEED)), brightness: 1 }
  }
}

/** Position around the stadium (0..1) of a world point: its angle around the center of the field. */
export function aroundAt(x: number, z: number): number {
  return Math.atan2(z, x) / (2 * Math.PI) + 0.5
}
