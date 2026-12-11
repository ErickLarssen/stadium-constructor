// "Ajustar às normas" (phase 27, step 7): the stadium brought inside the limits of the feasibility
// warnings, changing as little as possible. Pure functions: no React, no three.js.
//
// Only what is out of a limit changes, and only to the nearest allowed value; everything else stays
// as the user left it. One fix can move another (lower steps bring the seats nearer, deeper steps
// make them flatter), so the fixes run again, at most FIT_ROUNDS times. Rules and limits:
//   row depth  < 0.80 m      -> 0.80 m                        (FEASIBILITY.minRowDepth)
//   aisles     > 28 seats    -> 28                            (FEASIBILITY.maxSeatsBetweenAisles)
//   runoff     < 2 m         -> 2 m                           (FEASIBILITY.minRunoff)
//   slope      > ~34°        -> steps lowered to 34°, in the tier and in each side with its own rake
//   standing   > 25°         -> that side's steps lowered to 25° (a side of its own); corners: not fixed
//   viewing    > 190 m       -> fewer rows in that tier, as few taken as possible
// Informations never change anything.

import { checkFeasibility, checkViewingDistance, FEASIBILITY, type FeasibilityResult, steepestRiser } from './feasibility'
import { activeOverride, applyOverride } from './sectionOverride'
import { isSectionBuilt, resolvePlanLayout } from './sectionPlan'
import type { SectionOverride, Side, StadiumSpec, Tier } from './spec'
import { resolveTiers, tierAt } from './tierLayout'
import { stepAngleDegrees, TIER_LIMITS } from './tierLimits'

/** Rounds of fixes (one fix can move another). */
export const FIT_ROUNDS = 3
/** Smallest C value the schema takes (spec.ts). */
const MIN_C_VALUE = 60

/** One thing "Ajustar às normas" changed. Degrees for the slopes, rows for the viewing distance. */
export type NormChange =
  | { rule: 'row-depth' | 'aisles'; tierLevel: number; from: number; to: number }
  | { rule: 'runoff'; from: number; to: number }
  | { rule: 'slope' | 'standing-slope'; tierLevel: number; side?: Side; from: number; to: number }
  | { rule: 'viewing-distance'; tierLevel: number; from: number; to: number }

export interface NormFit {
  spec: StadiumSpec
  changes: NormChange[]
  /** Warnings still there after the fixes (nothing to do automatically, e.g. a standing corner). */
  left: FeasibilityResult[]
}

/** The rake fields a tier or a side can have. */
type RakeFields = Pick<Tier, 'rake' | 'riserHeight' | 'topRiserHeight' | 'cValue'>

function withTier(spec: StadiumSpec, tierId: string, change: (tier: Tier) => Tier): StadiumSpec {
  return { ...spec, tiers: spec.tiers.map((tier) => (tier.id === tierId ? change(tier) : tier)) }
}

/** Steepest step (degrees) of a tier, or of one of its sides, in the stadium as it is. */
function angleOf(spec: StadiumSpec, tierId: string, side?: Side): number {
  const tier = resolveTiers(spec.tiers).find((t) => t.id === tierId)
  if (!tier) return 0
  const own = side ? tierAt(tier, { kind: 'side', side }) : tier
  return stepAngleDegrees(steepestRiser(own), own.rowDepth)
}

/**
 * The rake fields lowered until \`angle(fields)\` is at most \`max\` degrees: constant and progressive
 * steps are capped at the tallest allowed riser (rounded down to the cm); a C value rake gets a lower
 * C value (smaller steps), down to the schema minimum. Fields already inside stay.
 */
function lowerRake(fields: RakeFields, rowDepth: number, max: number, angle: (fields: RakeFields) => number): RakeFields {
  if (angle(fields) <= max + 1e-6) return fields
  if (fields.rake === 'cvalue') {
    let c = fields.cValue ?? 90
    while (c > MIN_C_VALUE && angle({ ...fields, cValue: c }) > max + 1e-6) c--
    return { ...fields, cValue: c }
  }
  const cap = Math.max(TIER_LIMITS.riserHeight.min, Math.floor(Math.tan((max * Math.PI) / 180) * rowDepth * 100 + 1e-9) / 100)
  const riserHeight = Math.min(fields.riserHeight, cap)
  return { ...fields, riserHeight, topRiserHeight: Math.max(riserHeight, Math.min(fields.topRiserHeight, cap)) }
}

const rakeOf = (tier: RakeFields): RakeFields => ({
  rake: tier.rake,
  riserHeight: tier.riserHeight,
  topRiserHeight: tier.topRiserHeight,
  ...(tier.cValue !== undefined ? { cValue: tier.cValue } : {}),
})

/** One round of fixes for the warnings found in \`spec\`. */
function fixRound(spec: StadiumSpec, warnings: readonly FeasibilityResult[], changes: NormChange[]): StadiumSpec {
  let next = spec
  const ids = new Set(warnings.map((w) => w.id))

  if (ids.has('row-depth')) {
    for (const tier of next.tiers) {
      if (tier.rowDepth >= FEASIBILITY.minRowDepth - 1e-6) continue
      changes.push({ rule: 'row-depth', tierLevel: tier.level, from: tier.rowDepth, to: FEASIBILITY.minRowDepth })
      next = withTier(next, tier.id, (t) => ({ ...t, rowDepth: FEASIBILITY.minRowDepth }))
    }
  }
  if (ids.has('aisles')) {
    for (const tier of next.tiers) {
      if (tier.aisleEvery <= FEASIBILITY.maxSeatsBetweenAisles) continue
      changes.push({ rule: 'aisles', tierLevel: tier.level, from: tier.aisleEvery, to: FEASIBILITY.maxSeatsBetweenAisles })
      next = withTier(next, tier.id, (t) => ({ ...t, aisleEvery: FEASIBILITY.maxSeatsBetweenAisles }))
    }
  }
  if (ids.has('runoff') && next.field.runoff < FEASIBILITY.minRunoff) {
    changes.push({ rule: 'runoff', from: next.field.runoff, to: FEASIBILITY.minRunoff })
    next = { ...next, field: { ...next.field, runoff: FEASIBILITY.minRunoff } }
  }
  if (ids.has('slope')) {
    const max = FEASIBILITY.maxSlopeDegrees
    for (const tier of [...next.tiers].sort((a, b) => a.level - b.level)) {
      // The tier itself.
      const before = angleOf(next, tier.id)
      if (before > max + 1e-6) {
        const fields = lowerRake(rakeOf(tier), tier.rowDepth, max, (f) => angleOf(withTier(next, tier.id, (t) => ({ ...t, ...f })), tier.id))
        next = withTier(next, tier.id, (t) => ({ ...t, ...fields }))
        changes.push({ rule: 'slope', tierLevel: tier.level, from: before, to: angleOf(next, tier.id) })
      }
      // Each side with its own rake.
      for (const section of tier.sections) {
        if (section.placement.kind !== 'side') continue
        const side = section.placement.side
        const current = next.tiers.find((t) => t.id === tier.id)!
        if (!activeOverride(current, side)) continue
        const sideBefore = angleOf(next, tier.id, side)
        if (sideBefore <= max + 1e-6) continue
        next = lowerSideRake(next, tier.id, side, max)
        changes.push({ rule: 'slope', tierLevel: tier.level, side, from: sideBefore, to: angleOf(next, tier.id, side) })
      }
    }
  }
  if (ids.has('standing-slope')) {
    const max = FEASIBILITY.maxStandingSlopeDegrees
    const layout = resolvePlanLayout(next)
    for (const tier of next.tiers) {
      for (const section of tier.sections) {
        if (section.seating !== 'standing' || section.placement.kind !== 'side' || !isSectionBuilt(section, layout)) continue
        const side = section.placement.side
        const before = angleOf(next, tier.id, side)
        if (before <= max + 1e-6) continue
        next = lowerSideRake(next, tier.id, side, max)
        changes.push({ rule: 'standing-slope', tierLevel: tier.level, side, from: before, to: angleOf(next, tier.id, side) })
      }
    }
  }
  if (warnings.some((w) => w.id === 'viewing-distance' && w.level === 'warning')) next = fitViewingDistance(next, changes)
  return next
}

/**
 * Seats too far (more than 190 m from the far corner): the farthest seats are the last rows of the
 * highest tier, so rows come off there first, as few as possible (binary search). Only when even the
 * fewest rows of that tier are not enough, it keeps them and the tier below gives rows too, and so on.
 */
function fitViewingDistance(spec: StadiumSpec, changes: NormChange[]): StadiumSpec {
  const tooFar = (candidate: StadiumSpec) => checkViewingDistance(candidate).some((r) => r.level === 'warning')
  let next = spec
  for (const tier of [...spec.tiers].sort((a, b) => b.level - a.level)) {
    if (!tooFar(next)) break
    const capped = (k: number) =>
      withTier(next, tier.id, (t) => ({
        ...t,
        rows: Math.min(t.rows, k),
        sections: t.sections.map((s) => (s.override?.rows !== undefined ? { ...s, override: { ...s.override, rows: Math.min(s.override.rows, k) } } : s)),
      }))
    const most = Math.max(tier.rows, ...tier.sections.map((s) => s.override?.rows ?? 0))
    let low = TIER_LIMITS.rows.min
    let high = most
    if (tooFar(capped(low))) {
      high = low
    } else {
      // The most rows that keep every seat within the limit.
      while (low < high) {
        const middle = Math.ceil((low + high) / 2)
        if (tooFar(capped(middle))) high = middle - 1
        else low = middle
      }
    }
    if (low < most) {
      changes.push({ rule: 'viewing-distance', tierLevel: tier.level, from: most, to: low })
      next = capped(low)
    }
  }
  return next
}

/** A side's rake lowered to \`max\` degrees, kept as that side's own measures (section.override). */
function lowerSideRake(spec: StadiumSpec, tierId: string, side: Side, max: number): StadiumSpec {
  const tier = spec.tiers.find((t) => t.id === tierId)!
  const section = tier.sections.find((s) => s.placement.kind === 'side' && s.placement.side === side)!
  const effective = applyOverride(tier, section.override)
  const setOverride = (fields: RakeFields): StadiumSpec =>
    withTier(spec, tierId, (t) => ({
      ...t,
      sections: t.sections.map((s) => (s.id === section.id ? { ...s, override: { ...s.override, ...fields } as SectionOverride } : s)),
    }))
  const fields = lowerRake(rakeOf(effective), effective.rowDepth, max, (f) => angleOf(setOverride(f), tierId, side))
  return setOverride(fields)
}

/** The stadium inside the limits of the feasibility warnings, and what changed. */
export function fitToNorms(spec: StadiumSpec): NormFit {
  let next = spec
  const changes: NormChange[] = []
  for (let round = 0; round < FIT_ROUNDS; round++) {
    const warnings = checkFeasibility(next).filter((r) => r.level === 'warning')
    if (warnings.length === 0) break
    const fixed = fixRound(next, warnings, changes)
    if (fixed === next) break
    next = fixed
  }
  return { spec: next, changes, left: checkFeasibility(next).filter((r) => r.level === 'warning') }
}

/** Whether "Ajustar às normas" can fix something now. */
export function canFitToNorms(spec: StadiumSpec): boolean {
  return fitToNorms(spec).changes.length > 0
}
