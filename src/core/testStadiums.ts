// Ready-made stadiums used for tests and for the performance check.
// Not a user-facing feature: the templates users choose from are in templates.ts (phase 21).

import { createDefaultSpec, createTierSections, type StadiumSpec } from './spec'

/**
 * A big closed stadium: 3 tiers, all 4 sides and 4 corners on (~67 thousand seats).
 * Used to check the 60 fps goal. In development, open the app with ?estadio=grande.
 */
export function createLargeStadiumSpec(): StadiumSpec {
  const spec = createDefaultSpec()
  spec.meta.stadiumName = 'Estádio de Teste (grande)'
  spec.tiers = [
    {
      id: 'tier-0',
      level: 0,
      rows: 25,
      rowDepth: 0.8,
      riserHeight: 0.4,
      rake: 'constant',
      topRiserHeight: 0.4,
      baseHeight: 1,
      setback: 8,
      aisleEvery: 20,
      sections: createTierSections('tier-0', true, true),
    },
    {
      id: 'tier-1',
      level: 1,
      rows: 20,
      rowDepth: 0.85,
      riserHeight: 0.5,
      rake: 'constant',
      topRiserHeight: 0.5,
      baseHeight: 2.5, // gap above the lower tier
      setback: 0, // right behind the lower tier
      aisleEvery: 20,
      sections: createTierSections('tier-1', true, true),
    },
    {
      id: 'tier-2',
      level: 2,
      rows: 20,
      rowDepth: 0.9,
      riserHeight: 0.55,
      rake: 'constant',
      topRiserHeight: 0.55,
      baseHeight: 2.5,
      setback: 0,
      aisleEvery: 20,
      sections: createTierSections('tier-2', true, true),
    },
  ]
  return spec
}
