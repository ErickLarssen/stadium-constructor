// Day and night (phase 16): the light of the scene for any moment of the change between them.
// `amount` goes from 0 (day) to 1 (night). Pure functions: no React, no three.js.
//
// By day: the sky, a white sun and a soft ambient light. At night: a dark sky with stars, a
// weak bluish moon and very little ambient light. What lights itself (screens, LED boards,
// halo) does not depend on these lights, so it stands out at night.

export type Vec3 = [number, number, number]

export interface SceneLight {
  ambientIntensity: number
  ambientColor: string
  /** The sun by day, the moon at night: one directional light (no shadows). */
  sunIntensity: number
  sunColor: string
  sunPosition: Vec3
  /** Plain background color (used when the sky is hidden, at night). */
  background: string
  /** Whether the day sky is drawn (it is swapped for the night background halfway through). */
  sky: boolean
  /** Brightness of the stars, 0 to 1. */
  stars: number
}

/** Where the sun is. Used by both the sky and the light, so the light comes from where the sun appears. */
export const SUN_POSITION: Vec3 = [150, 120, 80]
/** The moon: higher and from the other side. */
export const MOON_POSITION: Vec3 = [-120, 200, -60]

export const DAY: SceneLight = {
  ambientIntensity: 0.6,
  ambientColor: '#ffffff',
  sunIntensity: 1.6,
  sunColor: '#ffffff',
  sunPosition: SUN_POSITION,
  background: '#87a7c7',
  sky: true,
  stars: 0,
}

export const NIGHT: SceneLight = {
  ambientIntensity: 0.3,
  ambientColor: '#6f7fb8',
  sunIntensity: 0.5,
  sunColor: '#9fb4ff',
  sunPosition: MOON_POSITION,
  background: '#070b16',
  sky: false,
  stars: 1,
}

/** How long the change between day and night takes, in seconds. */
export const DAY_NIGHT_SECONDS = 1.2

const lerp = (a: number, b: number, t: number) => a + (b - a) * t

/** Mixes two #rrggbb colors. */
export function mixColor(a: string, b: string, t: number): string {
  const channel = (hex: string, i: number) => parseInt(hex.slice(1 + i * 2, 3 + i * 2), 16)
  const out = [0, 1, 2].map((i) => Math.round(lerp(channel(a, i), channel(b, i), t)))
  return `#${out.map((v) => v.toString(16).padStart(2, '0')).join('')}`
}

/**
 * Floodlights (step 2): each tower adds a white cone of light aimed at the stadium, as strong as
 * FLOODLIGHT_INTENSITY at night (off by day); with them the ambient light goes up a little and
 * turns white, like the glow of a lit stadium. Outside the cones the night stays dark.
 */
export const FLOODLIGHT_INTENSITY = 1.1
export const FLOODLIGHT_AMBIENT = 0.08

/** Strength of the light of each floodlight tower at `amount` of the change (0 by day). */
export function floodlightIntensity(amount: number): number {
  return FLOODLIGHT_INTENSITY * Math.min(1, Math.max(0, amount))
}

/** The light at `amount` (0 = day, 1 = night) of the change; `floodlit` when there are floodlights. */
export function sceneLight(amount: number, floodlit = false): SceneLight {
  const t = Math.min(1, Math.max(0, amount))
  return {
    ambientIntensity: lerp(DAY.ambientIntensity, NIGHT.ambientIntensity, t) + (floodlit ? FLOODLIGHT_AMBIENT * t : 0),
    // Floodlights make the ambient light white again.
    ambientColor: mixColor(DAY.ambientColor, floodlit ? '#e8ecf4' : NIGHT.ambientColor, t),
    sunIntensity: lerp(DAY.sunIntensity, NIGHT.sunIntensity, t),
    sunColor: mixColor(DAY.sunColor, NIGHT.sunColor, t),
    sunPosition: [0, 1, 2].map((i) => lerp(DAY.sunPosition[i], NIGHT.sunPosition[i], t)) as Vec3,
    background: mixColor(DAY.background, NIGHT.background, t),
    sky: t < 0.5,
    stars: t,
  }
}

/** One step of the change: moves `amount` toward the target (0 or 1) by `delta` seconds. */
export function stepAmount(amount: number, night: boolean, delta: number): number {
  const step = delta / DAY_NIGHT_SECONDS
  return night ? Math.min(1, amount + step) : Math.max(0, amount - step)
}
