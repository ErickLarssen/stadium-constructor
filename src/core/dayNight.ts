// Day and night (phase 16): the light of the scene for any moment of the change between them.
// `amount` goes from 0 (day) to 1 (night). Pure functions: no React, no three.js.
//
// Sunset (phase 22, photo mode): a second value, `sunset` (0 to 1), warms the light: the sun low
// on the horizon and orange, a reddish sky. At sunset the darkness is SUNSET_DARKNESS, so the
// floodlights and the LED (which follow `amount`) are lit a little.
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

/** The sun at sunset: low (about 10° above the horizon, so with shadows the stands do not darken the whole field), on the side of the day sun. */
export const SUNSET_SUN_POSITION: Vec3 = [420, 80, 170]

/** The light at full sunset (before the darkness of SUNSET_DARKNESS is added). */
export const SUNSET: Omit<SceneLight, 'sky' | 'stars'> = {
  ambientIntensity: 0.65,
  ambientColor: '#ffc8a0',
  sunIntensity: 1.5,
  sunColor: '#ff9248',
  sunPosition: SUNSET_SUN_POSITION,
  background: '#e48a5c',
}

/** How dark the sunset is (0 = day, 1 = night): enough to light the floodlights and the LED a little. */
export const SUNSET_DARKNESS = 0.35

/** The sky at sunset: more haze, so the low sun spreads a wide orange glow. */
export const SUNSET_SKY = { turbidity: 9, rayleigh: 3, mieCoefficient: 0.008 }

/**
 * The colors of the sunset sky (drawn over the day sky, scene/SunsetSky.tsx): orange at the
 * horizon, pink a little above, deep blue at the top, and a bright glow around the sun.
 */
export const SUNSET_SKY_COLORS = { horizon: '#ff9a4a', middle: '#d9788a', zenith: '#34497e', glow: '#ffe2a0' }

/** The haze far away at sunset (warm), mixed into the haze of each environment. */
export const SUNSET_FOG = '#d99a7a'

/** Time of day of the photo mode. The editor has only day and night. */
export type TimeOfDay = 'day' | 'sunset' | 'night'

/** Where the two values go for a time of day: darkness (amount) and warmth (sunset). */
export function timeOfDayTargets(time: TimeOfDay): { amount: number; sunset: number } {
  if (time === 'night') return { amount: 1, sunset: 0 }
  if (time === 'sunset') return { amount: SUNSET_DARKNESS, sunset: 1 }
  return { amount: 0, sunset: 0 }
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

/**
 * The light at `amount` (0 = day, 1 = night) of the change; `floodlit` when there are floodlights.
 * `sunset` (0 to 1) warms it toward SUNSET (photo mode); without it, the day and night of before.
 */
export function sceneLight(amount: number, floodlit = false, sunset = 0): SceneLight {
  const t = Math.min(1, Math.max(0, amount))
  const light = dayNightLight(t, floodlit)
  const s = Math.min(1, Math.max(0, sunset))
  if (s === 0) return light
  // The warm light, darkened by the night that is left beyond the sunset's own darkness.
  const dark = Math.max(0, (t - SUNSET_DARKNESS) / (1 - SUNSET_DARKNESS))
  const warm = dayNightLight(dark, floodlit)
  const toward = (day: number, sunsetValue: number, night: number) => lerp(lerp(sunsetValue, night, dark), day, 1 - s)
  return {
    ambientIntensity: toward(light.ambientIntensity, SUNSET.ambientIntensity + (floodlit ? FLOODLIGHT_AMBIENT * t : 0), warm.ambientIntensity),
    ambientColor: mixColor(light.ambientColor, mixColor(SUNSET.ambientColor, warm.ambientColor, dark), s),
    sunIntensity: toward(light.sunIntensity, SUNSET.sunIntensity, warm.sunIntensity),
    sunColor: mixColor(light.sunColor, mixColor(SUNSET.sunColor, warm.sunColor, dark), s),
    sunPosition: [0, 1, 2].map((i) => toward(light.sunPosition[i], SUNSET.sunPosition[i], warm.sunPosition[i])) as Vec3,
    background: mixColor(light.background, mixColor(SUNSET.background, warm.background, dark), s),
    sky: light.sky,
    stars: light.stars,
  }
}

/** The plain change between day and night (phase 16). */
function dayNightLight(t: number, floodlit: boolean): SceneLight {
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

/** One step of a change: moves `value` toward `target` by `delta` seconds (a whole change takes DAY_NIGHT_SECONDS). */
export function stepToward(value: number, target: number, delta: number): number {
  const step = delta / DAY_NIGHT_SECONDS
  return value < target ? Math.min(target, value + step) : Math.max(target, value - step)
}

/** One step of the change: moves `amount` toward the target (0 or 1) by `delta` seconds. */
export function stepAmount(amount: number, night: boolean, delta: number): number {
  const step = delta / DAY_NIGHT_SECONDS
  return night ? Math.min(1, amount + step) : Math.max(0, amount - step)
}
