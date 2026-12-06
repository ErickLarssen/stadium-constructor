// LED facade (phase 16, step 4): a skin of LEDs on the outside wall of the stadium and the back
// of the roof, in the club colors. Its shape is the skin of core/facadeSkin.ts (pure functions);
// the pattern and its animation are drawn by the graphics card (scene/ledFacadeMaterial.ts), so
// nothing is redrawn frame by frame. Phase 17 can put the same material on its new facades.
//
//   seen from the side (one section)
//        ┌─┐ <- back of the roof (when there is one)
//        │ ║ <- LED skin, FACADE_OFFSET outside the wall (outside the facade style, if any)
//   stand│ ║
//   ─────┘ ║
//
// Every vertex carries `height`: 0 at the bottom of the skin, 1 at its top (for the patterns
// that change with height). The position along the stadium comes from the angle around the
// center of the field, computed by the material.

import { DECORATION_OFFSET } from './decorations'
import { facadeSkin, SKIN_BOTTOM, skinMesh } from './facadeSkin'
import type { MeshData } from './meshBuilder'
import type { StadiumSpec } from './spec'

/** How far outside the wall the skin is (so it never fights with the wall). */
export const FACADE_OFFSET = 0.08
/** With a facade style (phase 17), the LED goes outside its deepest pieces. */
export const STYLE_DEPTH = 0.7
/** With a decorative theme (phase 17, step 3), the LED goes this far outside it. */
export const OVER_DECORATION = 0.2
/** The skin starts this high (a dark plinth under it). */
export const FACADE_BOTTOM = SKIN_BOTTOM

export interface FacadeMesh extends MeshData {
  /** 0 at the bottom of the skin, 1 at its top, one per vertex. */
  heights: Float32Array
  /** Where the repeated club crest falls, four per vertex (facadeSkin SkinMesh.crest). */
  crest: Float32Array
}

/** Crests on the LED: one every CREST_SPACING crest sizes along the wall. */
export const CREST_SPACING = 2.5

/** The LED skin of a stadium (empty when the facade is off). World coordinates. */
export function buildLedFacade(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'lighting' | 'facade'> & Partial<Pick<StadiumSpec, 'decoration'>>): FacadeMesh {
  if (!spec.lighting?.facade) return { positions: new Float32Array(), normals: new Float32Array(), heights: new Float32Array(), crest: new Float32Array() }
  const { positions, normals, heights, crest } = skinMesh(facadeSkin(spec, ledOffset(spec)))
  return { positions, normals, heights, crest }
}

/** How far outside the wall the LED is: always outside the facade style and the decoration. */
export function ledOffset(spec: Pick<StadiumSpec, 'facade'> & Partial<Pick<StadiumSpec, 'decoration'>>): number {
  if (spec.decoration) return DECORATION_OFFSET + OVER_DECORATION
  return spec.facade ? FACADE_OFFSET + STYLE_DEPTH : FACADE_OFFSET
}

/**
 * Where a crest falls on the LED (the shader does the same): along = meters along the wall from
 * the middle of the section, up = meters from the middle of its height, half = half the length of
 * the section. Returns the point in the crest picture (0..1, y up) or null between crests, and
 * for crests that would not fit whole in the section (they would bend round a corner or touch the
 * crest of the next section).
 */
export function ledCrestPoint(along: number, up: number, size: number, half = Infinity): [number, number] | null {
  const spacing = size * CREST_SPACING
  const local = along / spacing
  const center = Math.floor(local + 0.5) * spacing
  if (Math.abs(center) + size / 2 > half) return null
  const dx = along - center
  const u = dx / size + 0.5
  const v = up / size + 0.5
  return u >= 0 && u <= 1 && v >= 0 && v <= 1 ? [u, v] : null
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
