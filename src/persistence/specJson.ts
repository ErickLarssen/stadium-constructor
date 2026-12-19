// Reading a stadium from text (JSON), with validation.
// Every stadium that comes from outside (a link or the browser storage) passes here:
// if it is not a valid StadiumSpec, it never reaches the scene.
// Stadiums in an older format are converted first (core/migrateSpec.ts).

import { upgradeFrontRing } from '../core/frontRing'
import { migrateSpec } from '../core/migrateSpec'
import { type StadiumSpec, stadiumSpecSchema } from '../core/spec'

/** Why a stadium could not be read. */
export type SpecProblem =
  /** Not readable at all (broken compression or broken JSON). */
  | 'corrupted'
  /** Readable, but not a valid stadium (missing fields, impossible values, unknown version). */
  | 'invalid'

export type SpecResult =
  | {
      ok: true
      spec: StadiumSpec
      /** The benches broke a rule of this version and were taken out (why, for the panel). */
      benchesNotice?: string
    }
  | { ok: false; problem: SpecProblem }

export function specToJson(spec: StadiumSpec): string {
  return JSON.stringify(spec)
}

export function specFromJson(json: string): SpecResult {
  let data: unknown
  try {
    data = JSON.parse(json)
  } catch {
    return { ok: false, problem: 'corrupted' }
  }
  const migrated = migrateSpec(data)
  const parsed = stadiumSpecSchema.safeParse(migrated)
  // A remodeled lower ring saved before phase 42 opens as the new one (frontRing.ts upgradeFrontRing).
  if (parsed.success) return { ok: true, spec: upgradeFrontRing(parsed.data) }
  // Benches that no longer fit (the rules changed, e.g. more room by the touchline since
  // 2026-12-07): open the stadium without them instead of refusing it, and say why.
  const issues = parsed.error.issues
  if (isObject(migrated) && 'benches' in migrated && issues.every((issue) => issue.path[0] === 'benches')) {
    const { benches: _dropped, ...rest } = migrated
    const again = stadiumSpecSchema.safeParse(rest)
    if (again.success) return { ok: true, spec: again.data, benchesNotice: `Os bancos de reservas saíram: ${issues[0].message}` }
  }
  return { ok: false, problem: 'invalid' }
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}
