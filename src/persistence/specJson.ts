// Reading a stadium from text (JSON), with validation.
// Every stadium that comes from outside (a link or the browser storage) passes here:
// if it is not a valid StadiumSpec, it never reaches the scene.
// Stadiums in an older format are converted first (core/migrateSpec.ts).

import { migrateSpec } from '../core/migrateSpec'
import { type StadiumSpec, stadiumSpecSchema } from '../core/spec'

/** Why a stadium could not be read. */
export type SpecProblem =
  /** Not readable at all (broken compression or broken JSON). */
  | 'corrupted'
  /** Readable, but not a valid stadium (missing fields, impossible values, unknown version). */
  | 'invalid'

export type SpecResult = { ok: true; spec: StadiumSpec } | { ok: false; problem: SpecProblem }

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
  const parsed = stadiumSpecSchema.safeParse(migrateSpec(data))
  return parsed.success ? { ok: true, spec: parsed.data } : { ok: false, problem: 'invalid' }
}
