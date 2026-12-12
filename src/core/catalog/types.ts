// The architecture catalogue (phase 29): what one facade design can say. A design is ONE ROW OF
// DATA; the engines (skinRun.ts, pieces.ts, relief.ts, paint.ts) turn it into shapes. Types only.
//
//   a facade = skin (color, drawing, relief) + layers of repeated pieces on it + a profile
//
// All sizes are in meters. They are a look, not a norm, unless a comment says otherwise.

/**
 * A color of a design. main and accent: the two colors of the design (the user can change them).
 * [tone, n]: that tone lighter (n > 0, up to 1 = white) or darker (n < 0, down to -1 = black).
 */
export type Tone = 'main' | 'accent' | 'primary' | 'secondary' | `#${string}` | ['main' | 'accent' | 'primary' | 'secondary', number]

/** simple = common and plain; medium; advanced = sophisticated or technological. */
export type DesignLevel = 'simple' | 'medium' | 'advanced'

/** Family shown in the filter of the gallery. */
export type DesignTheme = 'masonry' | 'metal' | 'fabric' | 'glass' | 'nature' | 'graphic' | 'light'

/**
 * The wall seen from the side:
 *   straight |   flare  /  (wider at the top)   taper \ (wider at the ground)
 *   belly    )   waist ( (narrow in the middle)  wavy: the top goes out and in around the stadium
 */
export type WallProfile = 'straight' | 'flare' | 'taper' | 'belly' | 'waist' | 'wavy'

/**
 * Shapes of the repeated pieces, all 1 × 1 × 1, standing on the wall (z from 0 out to 1):
 * box, dome (inflated square), diamond (inflated rhombus), hex (hexagon plate), pyramid, triangle
 * (triangular plate), triangleDown, scale (plate with a round lower edge), disc (round plate),
 * column (half cylinder), wedge (buttress: deep at the bottom, thin at the top), archRound and
 * archPointed (a panel with an arch cut out of it), bush (rounded plant). Closed on every side, for the
 * bars over a roof: beam (box), rod (round).
 */
export type PieceShape =
  | 'box' | 'dome' | 'diamond' | 'hex' | 'pyramid' | 'triangle' | 'triangleDown' | 'scale'
  | 'disc' | 'column' | 'wedge' | 'archRound' | 'archPointed' | 'bush' | 'beam' | 'rod'

/**
 * Which color of the list each piece gets: cycle (one after the other), random, checker, rows,
 * columns, up (the first color at the bottom, the last at the top, mixed between), patches (big spots), diagonal.
 */
export type ColorPick = 'cycle' | 'random' | 'checker' | 'rows' | 'columns' | 'up' | 'patches' | 'diagonal'

export interface LayerColors {
  colors: Tone[]
  pick?: ColorPick
  /** Random light and shade between pieces, 0 (none) to 0.4. */
  variation?: number
  /** How much it shines at night, 0 to 1. */
  glow?: number
  /** Below 1 the pieces let light through. */
  opacity?: number
}

/** Pieces in a grid all over the wall (engine "panels" and "arches"). */
export interface GridLayer extends LayerColors {
  kind: 'grid'
  shape: PieceShape
  /** Size of one cell (along × up). Leave out `height` for pieces as tall as the wall. */
  width: number
  height?: number
  /** How far the piece stands out from the wall (at most MAX_LAYER_DEPTH). */
  depth: number
  /** Share of the cell the piece fills (along, up). Without it, 0.96. More than 1 overlaps. */
  fill?: [number, number]
  /** Every other row moves by this share of a cell (0.5 = like bricks). */
  shift?: number
  /** Degrees: tilt = leaning out at the top (negative: at the bottom); turn = like a door; roll = in the plane of the wall. */
  tilt?: number
  turn?: number
  roll?: number
  /** Degrees added to `turn` from the bottom to the top of the wall (twisted blades). */
  twist?: number
  /** Random size of the pieces, 0 (all the same) to 0.9. */
  jitter?: number
  /** Share of the cells that have a piece, 0 to 1 (random). Without it, all. */
  density?: number
  /** Part of the wall the layer covers, as shares of its height (0 = ground, 1 = top). */
  from?: number
  to?: number
}

/**
 * Bars on the wall (engine "bars"): vertical; diamond (two crossing directions); nest (crossing at
 * random angles); weave (flat ribbons over and under); ropes (pairs crossing from the ground to the
 * top); branches (trunks that split upward); web (rays and rings); vee (V-shaped pillars); frames
 * (uprights and beams).
 */
export interface BarLayer extends LayerColors {
  kind: 'bars'
  layout: 'vertical' | 'diamond' | 'nest' | 'weave' | 'ropes' | 'branches' | 'web' | 'vee' | 'frames'
  /** Distance between bars along the wall. */
  spacing: number
  /** Width of a bar, and how far it stands out. */
  width: number
  depth: number
  /** vertical only: random distance between the bars, 0 to 0.9. */
  jitter?: number
}

/** Horizontal bands around the stadium (engine "lines"). */
export interface BandLayer extends LayerColors {
  kind: 'bands'
  /** Distance between bands, height of a band and how far it stands out. */
  spacing: number
  height: number
  depth: number
  /** Waves around the stadium, and how far up and down they go (meters). */
  waves?: number
  rise?: number
  /** One band that climbs like a spiral instead of closed rings. */
  spiral?: boolean
  /** Degrees: leaning out at the top (negative: at the bottom). */
  tilt?: number
}

export type FacadeLayer = GridLayer | BarLayer | BandLayer

/**
 * Drawings on the skin (engines "mosaic" and "cut-outs"). Cut-outs have holes that show a dark
 * inside by day and shine at night.
 *   color only: stripes (horizontal, `cells` of them in a copy), brick, herringbone, stone, pixels, plates, camo, tiles, stained
 *   with holes: brickLace, clay, bubbles, cells, dots, leaves, lace, stars, rain, barcode
 */
export type PaintPattern =
  | 'stripes' | 'brick' | 'herringbone' | 'stone' | 'pixels' | 'plates' | 'camo' | 'tiles' | 'stained'
  | 'brickLace' | 'clay' | 'bubbles' | 'cells' | 'dots' | 'leaves' | 'lace' | 'stars' | 'rain' | 'barcode'

export interface SkinPaint {
  pattern: PaintPattern
  /** Meters one copy of the drawing covers. */
  tile: number
  /** How many cells (bricks, bubbles...) across one copy. */
  cells: number
  /** Colors of the drawing; the meaning of each is in paint.ts (first = background or joint). */
  colors: Tone[]
  /** Size of the holes or of the second color, 0 to 1 (0.5 without it). */
  amount?: number
  /** The drawing is stretched over the whole height of the wall (for drawings that change from the bottom to the top). */
  stretch?: boolean
}

/**
 * Relief of the skin (engine "folds"): pleat (sharp vertical folds), crystal (random facets),
 * wave (horizontal waves), curtain (soft vertical waves), dune (slanted soft waves), hull
 * (overlapping horizontal strakes, like a boat), zigzag (folds that change side at every floor).
 */
export interface SkinRelief {
  form: 'pleat' | 'crystal' | 'wave' | 'curtain' | 'dune' | 'hull' | 'zigzag'
  /** Size of one fold, and its depth (at most MAX_LAYER_DEPTH). */
  size: number
  depth: number
}

export interface FacadeSkinLook {
  color: Tone
  /** glass: see-through; satin: shiny metal; matte without it. */
  finish?: 'matte' | 'satin' | 'glass'
  paint?: SkinPaint
  relief?: SkinRelief
  /** How much the skin (or only its holes, with cut-outs) shines at night, 0 to 1. */
  glow?: number
}

export interface FacadeDesign {
  /** Never changes once published: it is saved in the links. See docs/CATALOGO.md. */
  id: string
  name: string
  hint: string
  level: DesignLevel
  theme: DesignTheme
  /** The roof of the catalogue that goes well with it. */
  pair: string
  /** The two colors of the design until the user picks others. */
  main: 'primary' | 'secondary' | `#${string}`
  accent: 'primary' | 'secondary' | `#${string}`
  profile?: WallProfile
  skin: FacadeSkinLook
  layers?: FacadeLayer[]
}

/** Deepest relief or piece (meters): they must not reach the ramps and towers outside the corners. */
export const MAX_LAYER_DEPTH = 1.6
/** Most pieces and triangles of one design on any stadium; past it the pieces grow (pieces.ts). Measured in phase 29, step 2. */
export const MAX_PIECES = 12_000
export const MAX_TRIANGLES = 400_000
