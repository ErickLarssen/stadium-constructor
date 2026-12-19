// The StadiumSpec: the single source of truth that describes the whole stadium.
// The zod schema below validates any spec coming into the app, and the
// TypeScript types are generated from it (z.infer), so they never diverge.
//
// Directions (field length along X, width along Z):
//   north = +X end, south = -X end   (behind the goals)
//   east  = +Z side, west = -Z side  (along the touchlines)

import { OVAL_EXPONENT } from './superellipse'
import { z } from 'zod'
import { benchIssues, MAX_BENCH_SEATS, MIN_BENCH_SEATS } from './benches'
import { isFacadeDesign } from './catalog/facades'
import { hasCrown, isRoofDesign } from './catalog/roofs'
import { FIELD_LENGTH, FIELD_RUNOFF, FIELD_WIDTH } from './constants'
import { siteInLimits, SUNKEN_LIMITS } from './siteLimits'

/** Farthest a free plan control point can be from the center of the field (meters). */
export const FREE_PLAN_REACH = 200

/** Longest free text of a sign side (phase 27, step 5): longer ones get too small to read on the wall. */
export const SIGN_TEXT_MAX = 30

/** Longest seat text (phase 27, step 3): longer texts get too small on a side to be read. */
export const SEAT_TEXT_MAX = 12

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
  /**
   * Sector type (phase 11): popular (0.50 m seats, the default) or vip (0.60 m). Phase 27, step 4:
   * standing (no seats, a rail in front of every row; capacity by area). See seating.ts.
   */
  seating: z.enum(['popular', 'vip', 'standing']).optional(),
  /** Seat model of the section (outside the tribune); without it, the sector type decides. See seatModels.ts. */
  seatModel: z.enum(['simple', 'highBack', 'armchair']).optional(),
  /**
   * Straight sides only: a "tribuna de honra" block of 0.75 m seats in the middle of the side.
   * color: its seats' color (without it, the club secondary color, so it stands out).
   */
  tribune: z.object({ width: z.number().min(10).max(40), color: hexColor.optional() }).optional(),
  /**
   * Phase 26: this side has its own rows, rake and/or setback (anything left out comes from the tier).
   * Straight sides only (north, south, east, west). Same limits as the tier. setback is the tier
   * meaning (lower tier: from the field line; upper tiers: behind the tier below). See sectionOverride.ts.
   */
  override: z
    .object({
      rows: z.number().int().min(1).max(60).optional(),
      rake: z.enum(['constant', 'progressive', 'cvalue']).optional(),
      riserHeight: z.number().positive().max(2).optional(),
      topRiserHeight: z.number().positive().max(2).optional(),
      cValue: z.number().int().min(60).max(120).optional(),
      setback: z.number().min(-10).max(200).optional(),
    })
    .optional(),
  /**
   * Phase 26: a "paredão de camarotes" behind this side: `floors` floors of boxes stacked in a straight
   * wall, right behind the last row. Straight sides only, and only where no tier above is built at
   * that side (the store turns them off). 1 to 4 floors: REFERENCIAS.md, section 6 (Paredão de camarotes).
   * See boxWall.ts.
   */
  boxWall: z.object({ floors: z.number().int().min(1).max(4), style: z.enum(['glass', 'balcony', 'recessed']) }).optional(),
})

/**
 * A seat pattern (phase 11):
 *   rows   = bands of `band` rows, each band in the next color
 *   blocks = each block of seats between two aisles in the next color
 *   mosaic = colors mixed seat by seat (always the same mix for the same stadium)
 *   columns  = vertical stripes of `band` seats (phase 27, step 3)
 *   diagonal = diagonal stripes of `band` seats, moving one seat per row (phase 27, step 3)
 */
export const seatPatternSchema = z.object({
  kind: z.enum(['rows', 'blocks', 'mosaic', 'columns', 'diagonal']),
  colors: z.array(hexColor).min(2).max(3),
  band: z.number().int().min(1).max(10),
})

export const tierSchema = z.object({
  id: z.string().min(1),
  level: z.union([z.literal(0), z.literal(1), z.literal(2)]),
  rows: z.number().int().min(1).max(60),
  rowDepth: z.number().positive().max(3),
  /** Riser of the first row (and of every row when rake = constant). */
  riserHeight: z.number().positive().max(2),
  /**
   * constant = every step the same; progressive = steps grow taller up to topRiserHeight (phase 10);
   * cvalue = each step computed from the sightline quality cValue (phase 24, see tierLayout.ts cValueRisers).
   * riserHeight and topRiserHeight are kept (ignored) in cvalue, so switching back restores them.
   */
  rake: z.enum(['constant', 'progressive', 'cvalue']),
  /** Riser of the last row when rake = progressive (ignored when constant). */
  topRiserHeight: z.number().positive().max(2),
  /** rake = cvalue: the C value in millimeters (REFERENCIAS.md §1: 60 minimum, 90 preferred, 120 optimal). Default 90. */
  cValue: z.number().int().min(60).max(120).optional(),
  // Level 0: height of the first row above the grass.
  // Levels 1-2: vertical gap above the last step of the tier below (see tierLayout.ts).
  baseHeight: z.number().min(0).max(100),
  // Level 0: horizontal distance from the field line to the first row.
  // Levels 1-2: horizontal gap behind the last row of the tier below (0 = touching,
  // negative = overhang over the tier below, limited in resolveTiers).
  setback: z.number().min(-10).max(200),
  aisleEvery: z.number().int().min(1).max(100),
  /**
   * Upper tiers only: a band of glazed boxes (camarotes) in the gap between this tier and
   * the tier below (phase 11). style: glass (continuous glass front), balcony (glass set back
   * behind a balcony), recessed (glass set deep back). placement: sides = only the touchline
   * sides (east/west); all = every section. See boxGeometry.ts.
   */
  boxes: z
    .object({ style: z.enum(['glass', 'balcony', 'recessed']), placement: z.enum(['sides', 'all']) })
    .optional(),
  /**
   * TV broadcast booths (phase 11): a row of `booths` glazed booths and the main camera
   * platform at the top of this tier, on the main side (west). Only one tier can have them.
   */
  broadcast: z.object({ booths: z.number().int().min(4).max(20) }).optional(),
  /**
   * Dressing-room tunnel (phase 13), only on the LOWER tier: fixed (concrete mouth) or
   * retractable (plus a folding tube), coming out in the middle of the main side (west) or
   * behind a goal (north end).
   */
  tunnel: z
    .object({
      kind: z.enum(['fixed', 'retractable']),
      // 'corner' (2026-12-07): one tunnel on the diagonal of the south-west corner. The old 'end'
      // (behind the north goal) was dropped: stadiums and links that have it open with 'side'.
      position: z.preprocess((value) => (value === 'end' ? 'side' : value), z.enum(['side', 'corner'])),
    })
    .optional(),
  /** Vomitories (phase 14): openings in the middle of this tier, on some aisles (they take seats). */
  vomitories: z.literal(true).optional(),
  /** Seat color of the whole tier (phase 11); without it, the club seat color. */
  seatColor: hexColor.optional(),
  /** Seat pattern of the whole tier (phase 11); without it, one plain color. See seatPattern.ts. */
  seatPattern: seatPatternSchema.optional(),
  sections: z.array(sectionSchema),
})

/** Every place a section can be, as one word: the 4 sides and the 4 corners. */
export const placementKeySchema = z.enum(['north', 'south', 'east', 'west', 'ne', 'nw', 'se', 'sw'])

/** none = no roof; partial = covers the back half of the stands; full = covers every row. */
export const roofCoverageSchema = z.enum(['none', 'partial', 'full'])

/** One number per point of the roof (phase 30). */
const roofPointValues = (min: number, max: number) => z.array(z.number().min(min).max(max)).length(12)

/**
 * The shape of the roof (phase 30): 12 points around the stadium, the same places as the free plan, in
 * meters from the plain roof (core/roofShape.ts). Ranges = ROOF_POINT_RANGES there (limits of the
 * control; the real ones, REFERENCIAS.md §5, come with the dragging).
 */
export const roofPointsSchema = z.object({
  /** How much farther the front edge reaches toward the field (negative: it pulls back). */
  inner: roofPointValues(-40, 60),
  /** How far the eaves stand out past the back wall. */
  outer: roofPointValues(0, 30),
  /** How much higher the roof is there. */
  height: roofPointValues(0, 30),
  /** Symmetry when a point moves, like the free plan. Without it, each point alone. */
  mirror: z.enum(['sides', 'ends', 'both']).optional(),
})

export const roofSchema = z.object({
  /** The coverage of the whole stadium. */
  coverage: roofCoverageSchema,
  /**
   * Sections with their own coverage (phase 10, step 7), e.g. { south: 'none' }.
   * A section that is not listed follows `coverage`. Optional: older stadiums have none.
   */
  sectionCoverage: z.partialRecord(placementKeySchema, roofCoverageSchema).optional(),
  /**
   * Roof style (phase 12): flat (concrete slab), metal (thin steel sheet with a folded front edge),
   * membrane (fabric stretched between steel ribs), arch (curved, rising in the middle), or
   * catalog (phase 30): the design of the catalogue named in `design` (core/catalog/roofs.ts).
   */
  style: z.enum(['flat', 'metal', 'membrane', 'arch', 'catalog']),
  /** Only with style 'catalog': which design, and its two colors when the user changed them (`color` stays for the other styles). */
  design: z.string().refine(isRoofDesign, { message: 'Esta cobertura não existe no catálogo.' }).optional(),
  main: hexColor.optional(),
  accent: hexColor.optional(),
  /** Material (phase 12): opaque, or translucent (polycarbonate, lets light through). Without it, opaque. */
  material: z.enum(['opaque', 'translucent']).optional(),
  /**
   * Exposed structure (phase 12): truss = steel trusses under the roof; masts = masts behind
   * the stands with cables holding the roof. Without it, none (the back wall holds the roof).
   */
  structure: z.enum(['truss', 'masts']).optional(),
  /**
   * Roof per tier (phase 12): how many tiers, counted from the top, the roof reaches
   * (1 = only the upper tier, 2 = upper and middle). Without it (or with as many as the
   * stadium has), it reaches every tier.
   */
  reach: z.number().int().min(1).max(2).optional(),
  /**
   * Retractable roof (phase 12): two panels over the field sliding on rails that rest on the
   * east and west roofs (drawn only when both have a roof). closed: whether it is closed.
   */
  retractable: z.object({ closed: z.boolean() }).optional(),
  /** The shape of the roof by points (phase 30). Without it, the plain roof. */
  points: roofPointsSchema.optional(),
  color: hexColor,
})

/** Style of one end of the stadium (behind a goal). See layout.ends. */
export const endStyleSchema = z.enum(['same', 'closed', 'open'])

/**
 * The shape of the whole stadium seen from above (phase 10). Same for every tier
 * (decision of 2026-12-06: mixing shapes makes upper tiers cross the lower ones).
 */
export const layoutSchema = z.object({
  /**
   * rounded = curved corners (the original shape); rectangular = 4 separate straight stands,
   * corners always open; square = corners closed at a right angle; oval = one continuous ellipse;
   * free (phase 28) = a closed curve through control points (layout.free; see core/freePlan.ts).
   */
  shape: z.enum(['rounded', 'rectangular', 'square', 'oval', 'free']),
  /**
   * Free plan (phase 28): the control points of the base curve, world meters [x, z], 12 of them, in
   * order of growing angle starting near +x. Kept when the shape changes, so going back to "Livre"
   * gives the same curve. Required with shape 'free' (checked below).
   */
  free: z
    .object({
      points: z.array(z.tuple([z.number().min(-FREE_PLAN_REACH).max(FREE_PLAN_REACH), z.number().min(-FREE_PLAN_REACH).max(FREE_PLAN_REACH)])).length(12),
      /** Symmetry used when dragging (step 3): sides (east = west), ends (north = south), both. Without it, free. */
      mirror: z.enum(['sides', 'ends', 'both']).optional(),
    })
    .optional(),
  /** Oval only: extra distance behind the goals, in meters (a minimum is applied so the ellipse clears the field). */
  ovalEndSpace: z.number().min(0).max(100),
  /**
   * Oval only (phase 25): the exponent n of the rings, |x/a|^n + |z/b|^n = 1. 2 = ellipse (the
   * oval of before); up to 6, squarer corners. Optional: without it, 2. Limits: OVAL_EXPONENT in
   * core/superellipse.ts (a project decision, not a REFERENCIAS.md number).
   */
  ovalExponent: z.number().min(OVAL_EXPONENT.ellipse).max(OVAL_EXPONENT.max).optional(),
  /** Oval only: athletics track between the stands and the field. */
  track: z.object({ enabled: z.boolean(), color: hexColor }),
  /**
   * Oval only (phase 35, redone in phase 42): the athletics track taken out and the lower tier
   * remodeled, its front brought to the field in the field's shape (see core/frontRing.ts).
   * setback = distance of its first row from the field line. lift = 0 since phase 42 (phase 35 raised
   * the stands over a lowered pitch; a stadium saved then is upgraded when opened).
   * Optional: without it, no remodeled ring. Ignored unless the shape is oval with both ends "same".
   */
  frontRing: z
    .object({
      setback: z.number().min(0).max(30),
      lift: z.number().min(0).max(5),
      /**
       * Phase 42: where the first row is along the touchlines (the lower tier's setback is where it is
       * behind the goals). Computed with the ring (frontRing.ts remodel); without it, the same as behind the goals.
       */
      sideSetback: z.number().min(0).max(30).optional(),
      /**
       * Phase 42: the lower tier as it was before the remodeling (its oval: where it started and ended,
       * its steps and height), to draw the old oval and to give it back when turned off. Without it, a
       * stadium saved before phase 42 (persistence upgrades it: upgradeFrontRing).
       */
      oval: z
        .object({
          setback: z.number(),
          rows: z.number().int().min(1).max(60),
          rowDepth: z.number().positive().max(3),
          rake: z.enum(['constant', 'progressive', 'cvalue']),
          riserHeight: z.number().positive().max(2),
          topRiserHeight: z.number().positive().max(2),
          cValue: z.number().int().min(60).max(120).optional(),
          baseHeight: z.number().min(0).max(100),
        })
        .optional(),
    })
    .optional(),
  /**
   * Each end (behind the goals) can have its own style (phase 10, step 8):
   * same = follows the stadium shape; closed = straight end stand with corners closed at a
   * right angle; open = straight end stand, its two corners never built.
   * Optional: a stadium without it has both ends "same".
   */
  ends: z.object({ north: endStyleSchema, south: endStyleSchema }).optional(),
})

/** Current version of the StadiumSpec format. Older versions are converted by migrateSpec(). */
export const SPEC_VERSION = 2

export const stadiumSpecSchema = z.object({
  version: z.literal(SPEC_VERSION),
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
  layout: layoutSchema,
  tiers: z.array(tierSchema).max(3),
  roof: roofSchema,
  /**
   * Goals (phase 13): net style (box = rectangular, veil = "véu de noiva") and net color.
   * The goals are always drawn; without this block, box nets in white.
   */
  goals: z.object({ netStyle: z.enum(['box', 'veil']), netColor: hexColor }).optional(),
  /** The grass (phase 13): mowing pattern. Without it, plain (one color). */
  pitch: z.object({ pattern: z.enum(['plain', 'stripes', 'checker', 'circles']) }).optional(),
  /**
   * Advertising boards around the field (phase 13): static or LED, 1 to 6 texts of fictitious
   * sponsors (up to 20 characters each), background and text colors. Without it, no boards.
   */
  boards: z
    .object({
      kind: z.enum(['static', 'led']),
      texts: z.array(z.string().max(20)).min(1).max(6),
      background: hexColor,
      textColor: hexColor,
      /** LED strips on the front of every upper tier (same texts). Without it, none. */
      tierStrips: z.literal(true).optional(),
    })
    .optional(),
  /**
   * Floodlights (phase 16): 'towers' = masts on top of the stands at the corners (until 2026-12-07,
   * tall towers on the ground outside), fixtures on the roof edge, a light ring
   * under it (these two need a roof; without one they are not drawn), or long light bars on top of
   * the west and east stands (2026-12-06; only on an oval with no roof). They light
   * up at night (a viewer choice, not part of the stadium). Without it, none.
   */
  /**
   * Facade style (phase 17): what the outside wall is made of. `color` is optional (each style
   * has its own default). Without it, the wall is painted in the club primary color.
   */
  facade: z
    .object({
      style: z.enum(['concrete', 'metal', 'cushions', 'truss', 'glass', 'catalog']),
      color: hexColor.optional(),
      /**
       * Phase 29, only with style 'catalog': which design of the catalogue (core/catalog/facades.ts),
       * and what the user changed in it: second color, shape of the wall seen from the side, size of the pieces.
       */
      design: z.string().refine(isFacadeDesign, { message: 'Esta fachada não existe no catálogo.' }).optional(),
      accent: hexColor.optional(),
      profile: z.enum(['straight', 'flare', 'taper', 'belly', 'waist', 'wavy']).optional(),
      size: z.number().min(0.5).max(2).optional(),
    })
    .refine((facade) => (facade.style === 'catalog') === (facade.design !== undefined), { message: 'A fachada do catálogo precisa de um modelo.' })
    .optional(),
  /**
   * Structural towers (phase 17, step 2): one tall tower outside each corner holding up the
   * roof (it needs a roof). With floodlight towers, their heads sit on top of them.
   */
  towers: z.object({ style: z.enum(['concrete', 'lattice']) }).optional(),
  /** Decorative theme (phase 17, step 3): original designs on the outside. Without it, none. */
  decoration: z.object({ theme: z.enum(['geometric', 'tent', 'dune']) }).optional(),
  /**
   * Stadium name sign (phase 17, step 4): on the main side (west) or on all four sides. Phase 27,
   * step 5: textColor (without it, the club secondary color), background (a board behind the letters;
   * without it, loose letters with a dark outline) and a free text per side (without it, the stadium name).
   */
  sign: z
    .object({
      sides: z.enum(['main', 'all']),
      textColor: hexColor.optional(),
      background: hexColor.optional(),
      texts: z
        .object({
          west: z.string().max(SIGN_TEXT_MAX).optional(),
          north: z.string().max(SIGN_TEXT_MAX).optional(),
          east: z.string().max(SIGN_TEXT_MAX).optional(),
          south: z.string().max(SIGN_TEXT_MAX).optional(),
        })
        .optional(),
    })
    .optional(),
  /**
   * Stand finish (phase 27, step 2): color of the concrete steps, of the front wall (parapet; without
   * it, the club secondary color) and a railing at the front of every stand (glass, metal or
   * concrete). Without the block, the stands look as before: no railing.
   */
  /**
   * Text made of seat colors (phase 27, step 3): up to 12 letters, digits or spaces (capitals), on
   * one straight side of one tier, centered. color: the letters (without it, the club secondary
   * color). Never on the same side and tier as the crest mosaic (checked below). See seatText.ts.
   */
  seatText: z
    .object({
      text: z.string().min(1).max(SEAT_TEXT_MAX).regex(/^[A-Z0-9 ]+$/),
      side: sideSchema,
      tier: z.union([z.literal(0), z.literal(1), z.literal(2)]),
      color: hexColor.optional(),
    })
    .optional(),
  standFinish: z
    .object({
      concrete: hexColor.optional(),
      parapet: hexColor.optional(),
      railing: z.enum(['glass', 'metal', 'concrete']).optional(),
    })
    .optional(),
  /**
   * Substitutes' benches (phase 18): two mirrored benches on the west side. seats per bench,
   * seat model, seat color (without it, the club colors) and the distance from the halfway line
   * to the inner end of each technical area. Rules in core/benches.ts (benchIssues).
   */
  benches: z
    .object({
      style: z.enum(['pitch', 'sunken', 'stand']),
      seats: z.number().int().min(MIN_BENCH_SEATS).max(MAX_BENCH_SEATS),
      seatModel: z.enum(['shell', 'armchair']),
      color: hexColor.optional(),
      distance: z.number().min(0).max(100),
    })
    .optional(),
  /**
   * The club crest (phase 19): outline shape, pattern of the background, colors (background,
   * pattern, details; without them, the club colors and a dark one), up to 4 initials and a simple
   * symbol. Drawn by core/crest.ts. Without it, the provisional crest (club colors and initials).
   */
  crest: z
    .object({
      shape: z.enum(['shield', 'round', 'triangle', 'diamond', 'square']),
      pattern: z.enum(['plain', 'stripes', 'halves', 'diagonal', 'cross']),
      colors: z.tuple([hexColor, hexColor, hexColor]).optional(),
      initials: z.string().regex(/^[A-Z0-9]{0,4}$/, 'As iniciais do escudo devem ter até 4 letras maiúsculas ou números, sem acentos.'),
      symbol: z.enum(['none', 'star', 'ball', 'crown', 'bolt', 'anchor', 'bird']),
      /** Painted on the grass behind the goal lines, beside the goals (step 3). */
      goalEnds: z.boolean().optional(),
      /** Painted on the grass beside the field, along both touchlines (phase 27, step 6). See sideCrests.ts. */
      sides: z.boolean().optional(),
      /** Painted on top of the roof over the main side, and repeated on the LED facade (step 4). */
      roof: z.boolean().optional(),
      led: z.boolean().optional(),
      /** Seat mosaic (step 5): the seats of one section of a tier form the crest. */
      seats: z.object({ side: z.enum(['east', 'north', 'south']), tier: z.union([z.literal(0), z.literal(1), z.literal(2)]) }).optional(),
    })
    .optional(),
  lighting: z
    .object({
      floodlights: z.enum(['towers', 'roof-edge', 'ring', 'bars']).optional(),
      /** LED on the outside wall and the back of the roof, in the club colors (step 4). */
      facade: z.object({ pattern: z.enum(['solid', 'gradient', 'stripes', 'pulse', 'waves']) }).optional(),
      /** Phase 39: the street lights (core/streetLights.ts). On unless false, so every stadium has them by default. */
      streetLights: z.literal(false).optional(),
    })
    .refine((lighting) => lighting.floodlights !== undefined || lighting.facade !== undefined || lighting.streetLights === false, {
      message: 'A iluminação precisa de refletores ou de LED na fachada.',
    })
    .optional(),
  /**
   * Video screens (phase 15): where (behind the goals, in the corners, hung over the center, a 360° LED ring, or the halo: a tall band of screens hung all around the roof edge), size and what they show
   * (score, stadium name, crest, or each in turn). Without it, none.
   */
  screens: z
    .object({
      positions: z.array(z.enum(['ends', 'corners', 'center', 'ring', 'halo'])).min(1).max(4),
      size: z.enum(['small', 'medium', 'large']),
      content: z.enum(['score', 'name', 'crest', 'rotate']),
    })
    .optional(),
  /** Outside exits (phase 14): helical ramps at the four outer corners. Without it, none. */
  exits: z.enum(['ramps']).optional(),
  /**
   * The operation around the stadium (phase 33; core/perimeter.ts): the outer fence (FIFA 5.1)
   * and the turnstiles (as many as the capacity needs). Without it, neither.
   */
  // Step 3: teamBuses, the team bus bay and the mixed zone; step 4: tvAndVip, the TV compound and the
  // VIP parking; step 5: transport, the bus stop and the metro entrance (optional so older links still open).
  // Phase 36: entrances, a portal on the facade in front of every bank of turnstiles (core/entrances.ts);
  // furniture, the lamps, benches and bins along their walkways.
  operation: z.object({ fence: z.boolean(), turnstiles: z.boolean(), teamBuses: z.boolean().optional(), tvAndVip: z.boolean().optional(), transport: z.boolean().optional(), entrances: z.boolean().optional(), furniture: z.boolean().optional() }).optional(),
  /**
   * Surroundings (phase 20): the environment around the stadium (ground and sky; core/surroundings.ts).
   * Without it, the plain neutral ground of before.
   */
  surroundings: z
    .object({
      environment: z.enum(['city', 'park', 'countryside', 'desert', 'mountains', 'coast']),
      // Elements around the stadium (step 3; core/surroundingElements.ts). Without it, none.
      elements: z
        .array(z.enum(['plaza', 'parking', 'streets', 'trees']))
        .max(4)
        .refine((list) => new Set(list).size === list.length, { message: 'Elemento do entorno repetido.' })
        .optional(),
    })
    .optional(),
  /**
   * Lot (phase 32): a rectangle lined up with the field that the stadium must fit in (core/site.ts).
   * length along the field (X), width across it (Z), offsetX/offsetZ = where its center is, in meters.
   * Without it, no limit.
   */
  site: z
    .object({
      length: z.number(),
      width: z.number(),
      offsetX: z.number(),
      offsetZ: z.number(),
      // Step 2: sides that face a street; the stadium may hang over them, high enough.
      streets: z
        .array(z.enum(['north', 'south', 'east', 'west']))
        .max(4)
        .refine((list) => new Set(list).size === list.length, { message: 'Rua repetida no lote.' })
        .optional(),
      // Step 3: the pitch `depth` meters below the street (REFERENCIAS.md §6, SoFi: 30 m), with a retaining wall or a slope.
      sunken: z.object({ depth: z.number().min(SUNKEN_LIMITS.min).max(SUNKEN_LIMITS.max), edge: z.enum(['wall', 'slope']), fill: z.enum(['ground', 'lake', 'hill']).optional() }).optional(),
    })
    .refine(siteInLimits, { message: 'O lote passa dos limites do terreno.' })
    .optional(),
}).superRefine((spec, ctx) => {
  // A roof of the catalogue names its design; the other styles have none (phase 30).
  if ((spec.roof.style === 'catalog') !== (spec.roof.design !== undefined)) {
    ctx.addIssue({ code: 'custom', path: ['roof'], message: 'A cobertura do catálogo precisa de um modelo.' })
  }
  if (spec.roof.retractable && hasCrown(spec.roof)) {
    ctx.addIssue({ code: 'custom', path: ['roof'], message: 'A estrutura alta desta cobertura ocupa o lugar dos painéis retráteis: escolha só um.' })
  }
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
  // Only upper tiers can overhang: the lower tier cannot start inside the field.
  if (spec.tiers.some((tier) => tier.level === 0 && tier.setback < 0)) {
    ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'O anel inferior não pode ter recuo negativo.' })
  }
  // Boxes sit between a tier and the tier below: the lower tier has nothing below it.
  if (spec.tiers.some((tier) => tier.level === 0 && tier.boxes)) {
    ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'O anel inferior não pode ter camarotes.' })
  }
  // The TV booths are one row in the whole stadium.
  if (spec.tiers.filter((tier) => tier.broadcast).length > 1) {
    ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'As cabines de TV ficam em um anel só.' })
  }
  // The tunnel comes out from under the lower tier.
  if (spec.tiers.some((tier) => tier.tunnel && tier.level !== 0)) {
    ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'O túnel fica no anel inferior.' })
  }
  // The tribuna de honra is a block in the middle of a straight side: never in a corner.
  if (spec.tiers.some((tier) => tier.sections.some((section) => section.tribune && section.placement.kind === 'corner'))) {
    ctx.addIssue({ code: 'custom', path: ['tiers'], message: 'A tribuna de honra só pode ficar em um lado, não em um canto.' })
  }
  // The halo hangs from the roof all around the field (phase 15, step 5).
  if (spec.screens?.positions.includes('halo') && !isFullRoof(spec.roof)) {
    ctx.addIssue({ code: 'custom', path: ['screens'], message: 'O halo 360° precisa de cobertura total em todos os lados e cantos.' })
  }
  // Substitutes' benches (phase 18): distance limits, room at pitch level, tunnel, tribune.
  for (const message of benchIssues(spec)) ctx.addIssue({ code: 'custom', path: ['benches'], message })
  // A free plan needs its points (phase 28).
  if (spec.layout.shape === 'free' && !spec.layout.free) {
    ctx.addIssue({ code: 'custom', path: ['layout', 'free'], message: 'A planta livre precisa dos seus pontos.' })
  }
  // A section shows the crest mosaic or the seat text, never both (phase 27, step 3).
  const mosaic = spec.crest?.seats
  if (mosaic && spec.seatText && mosaic.side === spec.seatText.side && mosaic.tier === spec.seatText.tier) {
    ctx.addIssue({ code: 'custom', path: ['seatText'], message: 'O texto e o escudo de cadeiras não podem ficar no mesmo setor.' })
  }
  if (spec.screens?.positions.includes('halo') && spec.screens.positions.includes('ring')) {
    ctx.addIssue({ code: 'custom', path: ['screens'], message: 'O halo 360° e o anel de LED ocupam o mesmo lugar: escolha só um.' })
  }
})

export type Side = z.infer<typeof sideSchema>
export type Corner = z.infer<typeof cornerSchema>
export type SectionPlacement = z.infer<typeof sectionPlacementSchema>
export type Section = z.infer<typeof sectionSchema>
export type SeatModel = NonNullable<Section['seatModel']>
export type SeatPattern = z.infer<typeof seatPatternSchema>
export type TierBoxes = NonNullable<Tier['boxes']>
export type Tier = z.infer<typeof tierSchema>
export type RoofPoints = z.infer<typeof roofPointsSchema>
export type Roof = z.infer<typeof roofSchema>
export type RoofCoverage = z.infer<typeof roofCoverageSchema>
export type RoofStyle = Roof['style']
/** The styles of phase 12, without the catalogue. */
export type PlainRoofStyle = Exclude<RoofStyle, 'catalog'>
export type PlacementKey = z.infer<typeof placementKeySchema>
/** A side's own rows, rake and setback (phase 26). */
export type SectionOverride = NonNullable<z.infer<typeof sectionSchema>['override']>
export type SectionBoxWall = NonNullable<Section['boxWall']>
export type Layout = z.infer<typeof layoutSchema>
export type StadiumShape = Layout['shape']
export type EndStyle = z.infer<typeof endStyleSchema>
/** The two ends of the stadium, behind the goals. */
export type StadiumEnd = 'north' | 'south'
export type StadiumSpec = z.infer<typeof stadiumSpecSchema>
export type Goals = NonNullable<StadiumSpec['goals']>
export type GoalNetStyle = Goals['netStyle']
export type GrassPattern = NonNullable<StadiumSpec['pitch']>['pattern']
export type Boards = NonNullable<StadiumSpec['boards']>
/** The goals of a stadium that does not choose: box nets in white. */
export const DEFAULT_GOALS: Goals = { netStyle: 'box', netColor: '#ffffff' }

/** The one-word name of a placement: the side ("north"…) or the corner ("ne"…). */
export function placementKey(placement: SectionPlacement): PlacementKey {
  return placement.kind === 'side' ? placement.side : placement.corner
}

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

/** The layout of a stadium that does not choose one: rounded corners, no track. */
export function createDefaultLayout(): Layout {
  return { shape: 'rounded', ovalEndSpace: 30, track: { enabled: false, color: '#b5523b' } }
}

/** Returns a fresh copy of the default stadium: 1 lower tier on the 4 sides. */
export function createDefaultSpec(): StadiumSpec {
  return {
    version: SPEC_VERSION,
    meta: {
      stadiumName: 'Arena Nova',
      clubName: 'Esporte Clube Exemplo',
      colors: { primary: '#1e5aa8', secondary: '#ffffff', seat: '#1e5aa8' },
    },
    field: { length: FIELD_LENGTH, width: FIELD_WIDTH, runoff: FIELD_RUNOFF },
    layout: createDefaultLayout(),
    tiers: [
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
        sections: createTierSections('tier-0', true, false),
      },
    ],
    roof: { coverage: 'none', style: 'flat', color: '#d9d9d9' },
  }
}

/** Outside exits choice in the panel: none, or the kind stored in spec.exits. */
/** Text made of seat colors (phase 27, step 3). */
export type SeatText = NonNullable<StadiumSpec['seatText']>

/** Stand finish (phase 27, step 2). */
export type StandFinish = NonNullable<StadiumSpec['standFinish']>
export type RailingStyle = NonNullable<StandFinish['railing']>

/** Stadium name sign, or none. */
export type SignChoice = 'none' | NonNullable<StadiumSpec['sign']>['sides']
/** Decorative theme, or none. */
export type DecorationChoice = 'none' | NonNullable<StadiumSpec['decoration']>['theme']
/** Structural tower style, or none. */
export type TowerStyle = 'none' | NonNullable<StadiumSpec['towers']>['style']
/** Facade style, or none. */
export type FacadeStyle = 'none' | NonNullable<StadiumSpec['facade']>['style']
/** Floodlight style, or none. */
export type FloodlightKind = 'none' | NonNullable<NonNullable<StadiumSpec['lighting']>['floodlights']>
/** Pattern of the LED facade, or none. */
export type FacadePattern = 'none' | NonNullable<NonNullable<StadiumSpec['lighting']>['facade']>['pattern']
export type ExitKind = 'none' | NonNullable<StadiumSpec['exits']>

/** Whether the roof is full everywhere: the whole stadium and every section with its own coverage. */
export function isFullRoof(roof: Pick<Roof, 'coverage' | 'sectionCoverage'>): boolean {
  return roof.coverage === 'full' && Object.values(roof.sectionCoverage ?? {}).every((coverage) => coverage === 'full')
}
