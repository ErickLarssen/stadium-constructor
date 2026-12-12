// The architecture catalogue (phase 30): what one roof design can say. Like the facades, a design is
// ONE ROW OF DATA; the engines (roofSurface.ts, roofPieces.ts) turn it into shapes. Types only.
//
//   a roof = surface (slab, folds, shells or tents) + steel frame + front edge + repeated pieces + points
//
//   seen from the side            ___/\___/\___      surface: only ever ABOVE the underside line
//   field  <- front edge  =======================|   underside line (the same of the plain roof)
//                                                |   back wall
//
// The underside line never changes, so the clearance over the seats, the lamps, the screens and the
// rain map stay right with any design. The surface always comes down to that line at the back wall.
// All sizes are in meters. They are a look, not a norm, unless a comment says otherwise.

import type { DesignLevel, DesignTheme, LayerColors, PieceShape, Tone } from './types'

/**
 * Form of the surface.
 * Slabs:  slab (flat, with `thickness`), courses (overlapping strips, like roof tiles), open (no
 *         surface: only the frame and the pieces, for blades with gaps).
 * Folds:  pleat (sharp folds from the front to the back), origami (triangles), hull (upturned boats
 *         side by side, with a keel on top).
 * Shells: puff (round cushions), lip (the front edge curls up).
 * Tents:  peak (cones of fabric), pyramid (square modules), sail (twisted triangles of fabric).
 */
export type RoofForm = 'slab' | 'courses' | 'open' | 'pleat' | 'origami' | 'hull' | 'puff' | 'lip' | 'peak' | 'pyramid' | 'sail'

export interface RoofSurface {
  form: RoofForm
  /** Size of one fold, cushion or tent: along the edge, and from the front to the back (courses: one strip). */
  bay?: number
  row?: number
  /** How high it goes over the underside line (at most MAX_ROOF_RISE). */
  rise?: number
  /** slab only. Without it, 0.3. */
  thickness?: number
  /** pleat only: share of the depth, from the back wall, where the folds reach their full height (0.2 without it; 1 = only at the front). */
  grow?: number
  /** Colors of the surface and which one each part gets (sides = each side of a fold). Without them, all `main`. */
  colors?: Tone[]
  pick?: 'bays' | 'sides' | 'rows' | 'checker' | 'random'
  /** Painted ribs from the front to the back, one every this many meters (sheets and tiles). */
  ribs?: number
}

/** Steel under or through the surface: beams from the front to the back, and across them. */
export interface RoofFrame {
  color: Tone
  /** Side of the square section of a beam. */
  size: number
  /** Distance between the beams from the front to the back, and between the ones across. */
  beams?: number
  rows?: number
  /** A post in the middle of each tent, going this much over its top. */
  posts?: number
}

/** Pieces in rows on the roof (solar panels, blades, plants). */
export interface RoofPieces extends LayerColors {
  shape: PieceShape
  /** Along the edge, from the front to the back, and up. */
  width: number
  length: number
  height: number
  /** Distance between two rows, when it is not the length of a piece. */
  every?: number
  /** Share of the cell the piece fills (along, across). Without it, 0.96. */
  fill?: [number, number]
  /** Degrees: the side toward the field goes up. */
  tilt?: number
  /** Random size, 0 (all the same) to 0.9, and share of the cells with a piece (random). */
  jitter?: number
  density?: number
}

export interface RoofDesign {
  /** Never changes once published: it is saved in the links. See docs/CATALOGO.md. */
  id: string
  name: string
  hint: string
  level: DesignLevel
  theme: DesignTheme
  /** The facade of the catalogue that goes well with it. */
  pair: string
  /** The two colors of the design until the user picks others. */
  main: 'primary' | 'secondary' | `#${string}`
  accent: 'primary' | 'secondary' | `#${string}`
  /** glass: see-through; fabric: lets some light through; satin: shiny metal; matte without it. */
  finish?: 'matte' | 'satin' | 'glass' | 'fabric'
  surface: RoofSurface
  frame?: RoofFrame
  /** A band along the front edge: its height, color and how much it shines at night (0 to 1). */
  edge?: { height: number; color: Tone; glow?: number }
  pieces?: RoofPieces[]
  /**
   * Points of the design (12 numbers each, meters; roofShape.ts), added to the ones the user drags:
   * how the whole roof goes up and down, in and out, around the stadium.
   */
  shape?: { inner?: readonly number[]; outer?: readonly number[]; height?: readonly number[] }
}

/** Highest surface over the underside line (meters). A look: tall enough for the tents of the catalogue. */
export const MAX_ROOF_RISE = 9
