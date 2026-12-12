// Converts stadiums saved or shared in an older format to the current one,
// so old links and saves keep opening (see "Crescimento do StadiumSpec" in docs/ARQUITETURA.md).
//
// It works on raw data (before validation): each step adds what the newer version needs.
// The result is then validated by stadiumSpecSchema as usual.
//
// History:
//   v1 -> v2 (phase 10): stadium layout (shape, oval end space, track) and the rake of each tier.

import { createDefaultLayout, SPEC_VERSION } from './spec'

type Data = Record<string, unknown>

function isObject(value: unknown): value is Data {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** v1 -> v2: rounded stadium without a track; every tier keeps a constant rake. */
function fromV1(spec: Data): Data {
  const tiers = Array.isArray(spec.tiers)
    ? spec.tiers.map((tier) =>
        isObject(tier) ? { ...tier, rake: 'constant', topRiserHeight: tier.riserHeight } : tier,
      )
    : spec.tiers
  return { ...spec, version: 2, layout: createDefaultLayout(), tiers }
}

/**
 * Options the owner took out on 2026-12-12 (outside stairs; the separate envelope): an old stadium that
 * has them opens without them.
 */
function withoutRetired(spec: Data): Data {
  if (!('envelope' in spec) && spec.exits !== 'stairs') return spec
  const { envelope: _envelope, exits, ...rest } = spec
  return exits === undefined || exits === 'stairs' ? rest : { ...rest, exits }
}

/** Steps from each old version to the next one. */
const STEPS: Record<number, (spec: Data) => Data> = {
  1: fromV1,
}

/**
 * Brings any older stadium up to the current version. Data that is not a stadium,
 * already current or from an unknown version is returned as it is (validation will judge it).
 */
export function migrateSpec(data: unknown): unknown {
  if (!isObject(data)) return data
  let spec = data
  while (typeof spec.version === 'number' && spec.version < SPEC_VERSION && STEPS[spec.version]) {
    spec = STEPS[spec.version](spec)
  }
  return withoutRetired(spec)
}
