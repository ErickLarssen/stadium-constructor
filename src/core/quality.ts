// Graphics quality (phase 16, step 5): what each level turns on, and when to suggest a lower one.
// A viewer preference (store/useViewStore.ts), not part of the stadium or the link.
// Pure functions: no React, no three.js.

export type Quality = 'low' | 'medium' | 'high'

export interface QualitySettings {
  /** Pixel ratio range for the <Canvas> (lower = fewer pixels to draw). */
  dpr: [number, number]
  /** Glow around the floodlight lamps. */
  glow: boolean
  /** One cone of light per floodlight (true) or a single one from above the field (false). */
  lightPerSource: boolean
  /** Fine grid of LED dots on the facade. */
  ledDots: boolean
  /** Seats drawn as plain boxes (far fewer triangles) instead of their model. */
  simpleSeats: boolean
}

export const QUALITY: Record<Quality, QualitySettings> = {
  low: { dpr: [1, 1], glow: false, lightPerSource: false, ledDots: false, simpleSeats: true },
  medium: { dpr: [1, 1.25], glow: true, lightPerSource: false, ledDots: true, simpleSeats: false },
  high: { dpr: [1, 1.5], glow: true, lightPerSource: true, ledDots: true, simpleSeats: false },
}

export const QUALITY_LEVELS: readonly Quality[] = ['low', 'medium', 'high']
export const DEFAULT_QUALITY: Quality = 'high'

/** Below this the app suggests a lower quality (CLAUDE.md: warn below 30 fps). */
export const LOW_FPS = 30
/** Length of one measurement, and how many slow ones in a row it takes. */
export const FPS_WINDOW_SECONDS = 5
export const SLOW_WINDOWS = 2

/** The next lower level, or null at the lowest. */
export function lowerQuality(quality: Quality): Quality | null {
  const index = QUALITY_LEVELS.indexOf(quality)
  return index > 0 ? QUALITY_LEVELS[index - 1] : null
}

/** Whether the last measurements (frames per second, oldest first) call for a lower quality. */
export function shouldSuggestLowerQuality(windows: readonly number[], quality: Quality): boolean {
  if (lowerQuality(quality) === null || windows.length < SLOW_WINDOWS) return false
  return windows.slice(-SLOW_WINDOWS).every((fps) => fps < LOW_FPS)
}

/** A quality read from storage, or the default when missing or unknown. */
export function parseQuality(value: string | null): Quality {
  return QUALITY_LEVELS.includes(value as Quality) ? (value as Quality) : DEFAULT_QUALITY
}
