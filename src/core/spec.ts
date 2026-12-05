// The StadiumSpec: the single source of truth that describes the whole stadium.
// The zod schema below validates any spec coming into the app, and the
// TypeScript types are generated from it (z.infer), so they never diverge.
//
// Directions (field length along X, width along Z):
//   north = +X end, south = -X end   (behind the goals)
//   east  = +Z side, west = -Z side  (along the touchlines)

import { z } from 'zod'
import { FIELD_LENGTH, FIELD_RUNOFF, FIELD_WIDTH } from './constants'

const hexColor = z.string().regex(/^#[0-9a-fA-F]{6}$/, 'Cor deve estar no formato #rrggbb')

export const sideSchema = z.enum(['north', 'south', 'east', 'west'])
export const cornerSchema = z.enum(['ne', 'nw', 'se', 'sw'])

export const sectionPlacementSchema = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('side'), side: sideSchema }),
  z.object({ kind: z.literal('corner'), corner: cornerSchema }),
])

export const sectionSchema = z.object({
  id: z.string().min(1),
  placement: sectionPlacementSchema,
  enabled: z.boolean(),
  seatColor: hexColor.optional(),
})

export const tierSchema = z.object({
  id: z.string().min(1),
  level: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  rows: z.number().int().min(1).max(60),
  rowDepth: z.number().positive().max(3),
  riserHeight: z.number().positive().max(2),
  // Level 0: height of the first row above the grass.
  // Levels 1-2: vertical gap above the last step of the tier below (see tierLayout.ts).
  baseHeight: z.number().min(0).max(100),
  // Level 0: horizontal distance from the field line to the first row.
  // Levels 1-2: horizontal gap behind the last row of the tier below (0 = touching).
  setback: z.number().min(0).max(200),
  aisleEvery: z.number().int().min(1).max(100),
  sections: z.array(sectionSchema),
})

export const roofSchema = z.object({
  /** none = no roof; partial = covers the back half of the stands; full = covers every row. */
  coverage: z.enum(['none', 'partial', 'full']),
  /** Roof style. Only "flat" (a flat slab tilted up toward the field) for now; more in phase 12. */
  style: z.enum(['flat']),
  color: hexColor,
})

export const stadiumSpecSchema = z.object({
  version: z.literal(1),
  meta: z.object({
    stadiumName: z.string().max(80),
    clubName: z.string().max(80),
    colors: z.object({ primary: hexColor, secondary: hexColor, seat: hexColor }),
  }),
  field: z.object({
    length: z.number().positive().max(150),
    width: z.number().positive().max(100),
    runoff: z.number().min(0).max(30),
  }),
  tiers: z.array(tierSchema).max(3),
  roof: roofSchema,
}).superRefine((spec, ctx) => {
  // Tier levels must be 0, 1, 2… in sequence, without repeats or gaps,
  // because each upper tier starts where the one below ends.
  const levels = spec.tiers.map((tier) => tier.level).sort((a, b) => a - b)
  if (levels.some((level, index) => level !== index)) {
    ctx.addIssue({
      code: 'custom',
      path: ['tiers'],
      message: 'Os anéis devem ter níveis 0, 1, 2 em sequência, sem repetir nem pular.',
    })
  }
})

export type Side = z.infer<typeof sideSchema>
export type Corner = z.infer<typeof cornerSchema>
export type SectionPlacement = z.infer<typeof sectionPlacementSchema>
export type Section = z.infer<typeof sectionSchema>
export type Tier = z.infer<typeof tierSchema>
export type Roof = z.infer<typeof roofSchema>
export type StadiumSpec = z.infer<typeof stadiumSpecSchema>

const SIDES: Side[] = ['north', 'south', 'east', 'west']
const CORNERS: Corner[] = ['ne', 'nw', 'se', 'sw']

/** Builds the 8 sections of a tier: 4 sides and 4 corners. */
export function createTierSections(tierId: string, sidesEnabled: boolean, cornersEnabled: boolean): Section[] {
  return [
    ...SIDES.map((side) => ({
      id: `${tierId}-${side}`,
      placement: { kind: 'side' as const, side },
      enabled: sidesEnabled,
    })),
    ...CORNERS.map((corner) => ({
      id: `${tierId}-${corner}`,
      placement: { kind: 'corner' as const, corner },
      enabled: cornersEnabled,
    })),
  ]
}

/** Returns a fresh copy of the default stadium: 1 lower tier on the 4 sides. */
export function createDefaultSpec(): StadiumSpec {
  return {
    version: 1,
    meta: {
      stadiumName: 'Arena Nova',
      clubName: 'Esporte Clube Exemplo',
      colors: { primary: '#1e5aa8', secondary: '#ffffff', seat: '#1e5aa8' },
    },
    field: { length: FIELD_LENGTH, width: FIELD_WIDTH, runoff: FIELD_RUNOFF },
    tiers: [
      {
        id: 'tier-0',
        level: 0,
        rows: 25,
        rowDepth: 0.8,
        riserHeight: 0.4,
        baseHeight: 1,
        setback: 8,
        aisleEvery: 20,
        sections: createTierSections('tier-0', true, false),
      },
    ],
    roof: { coverage: 'none', style: 'flat', color: '#d9d9d9' },
  }
}
