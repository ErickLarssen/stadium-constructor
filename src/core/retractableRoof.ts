// Retractable roof (phase 12, step 4): two big panels over the field that slide on two long
// rail trusses resting on the roofs of the touchline sides (east and west).
// Pure functions: no React, no three.js. Everything here is in WORLD coordinates
// (field length along X, east side at +Z, west side at -Z).
//
//   seen from above (closed)           open
//   ┌──────── west roof ────────┐      ┌──────── west roof ────────┐
//   │═══rail═══════════════rail═│      │ [ panel W ]               │
//   │ [        panel W        ] │      │                           │
//   │ [        panel E        ] │      │   (field open to the sky) │
//   │═══rail═══════════════rail═│      │ [ panel E ]               │
//   └──────── east roof ────────┘      └──────── east roof ────────┘
//
// Closed, the panels meet over the middle of the field. Open, each one slides back over its
// side's roof. The panels are built in the CLOSED position; `slide` says how far each one
// moves (along Z) to open, so the scene only moves them (the animation rebuilds nothing).
//
// Rule (approved with the owner): it needs a roof on BOTH touchline sides, where the rails rest.

import { block, type MeshData, type PlanPoint, pointAtFraction, TriangleBuilder } from './meshBuilder'
import { BACK_WALL_THICKNESS, roofSeatAt, type RoofSpan, roofThickness, roofTopHeight } from './roofGeometry'
import { narrowestSpan, ROOF_WARP_STEP, type RoofWarp, warpRise } from './roofShape'
import { type PlanLayout, ROUNDED_LAYOUT, sectionPlan } from './sectionPlan'
import type { SectionPlacement, StadiumSpec } from './spec'
import type { RoofLook } from './catalog/roofs'

/** How far above the highest roof the rails run. */
export const RAIL_CLEARANCE = 2
/** Size of a rail truss (seen from its end). */
export const RAIL_HEIGHT = 1.5
export const RAIL_WIDTH = 1.2
/** Rails stand this far inside the ends of the field (so their legs rest on the side roofs). */
export const RAIL_INSET = 6
/** Thickness of a panel, and how much it overlaps the roofs around the opening (they run above them, so a generous overlap hides the gap from the side). */
export const PANEL_THICKNESS = 0.8
export const PANEL_OVERLAP = 4
/** Distance between two ribs on top of a panel. */
export const PANEL_RIB_SPACING = 8
/**
 * Skirts: thin flaps hanging from the edges of the CLOSED panels down onto the roofs below, so
 * the gap between the panels (which run above the roofs) and the roofs is closed. Shown only
 * when the roof is fully closed (opening, they would hit the roofs).
 */
export const SKIRT_THICKNESS = 0.1
/** The skirt goes this far into the roof below (no thin line of light at the bottom). */
export const SKIRT_TUCK = 0.3
/** Seconds the panels take to open or close. */
export const RETRACT_SECONDS = 4

const LEG = 0.8
const RIB = 0.3

export interface RetractableRoofParts {
  /** The two rail trusses and their legs (steel). */
  rails: MeshData
  /** The two panels in the CLOSED position: west one first. Roof color and material. */
  panels: [MeshData, MeshData]
  /** Steel ribs on top of each panel (move with it). */
  ribs: [MeshData, MeshData]
  /** Skirts around the closed panels (roof color and material); shown only when closed. */
  skirts: MeshData
  /** How far each panel moves along Z to open (west: negative, east: positive). */
  slide: [number, number]
  /** Highest point (top of the panels), for the camera framing. */
  top: number
  /** Farthest |Z| reached by the rails, for the camera framing. */
  reachZ: number
}

type PieceSpan = { placement: SectionPlacement; span: RoofSpan }

const isSide = (piece: PieceSpan, side: string) => piece.placement.kind === 'side' && piece.placement.side === side

/** Whether the retractable roof can be built: it needs a roof on both touchline sides (east and west). */
export function hasRetractableSupport(spans: readonly PieceSpan[]): boolean {
  return spans.some((piece) => isSide(piece, 'east')) && spans.some((piece) => isSide(piece, 'west'))
}

/** A box between two corners, with all 6 faces (its bottom is seen from below). */
function cuboid(out: TriangleBuilder, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number) {
  if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6 || z1 - z0 < 1e-6) return
  block(out, [
    [x0, y0, z0],
    [x1, y0, z0],
    [x1, y0, z1],
    [x0, y0, z1],
    [x0, y1, z0],
    [x1, y1, z0],
    [x1, y1, z1],
    [x0, y1, z1],
  ])
  out.quad([x0, y0, z0], [x1, y0, z0], [x1, y0, z1], [x0, y0, z1], [0, -1, 0])
}

/**
 * The retractable roof, or null when there is no roof on both touchline sides.
 * `spans` are the roof pieces of the stadium (stadiumRoofSpans).
 */
export function buildRetractableRoof(
  spans: readonly PieceSpan[],
  field: StadiumSpec['field'],
  layout: PlanLayout = ROUNDED_LAYOUT,
  style: RoofLook = 'flat',
  warp: RoofWarp | null = null,
): RetractableRoofParts | null {
  const plainWest = spans.find((piece) => isSide(piece, 'west'))
  const plainEast = spans.find((piece) => isSide(piece, 'east'))
  if (!plainWest || !plainEast) return null
  // With roof points (phase 30) the opening is measured where it is widest, so the panels always cover it.
  const widest = (piece: PieceSpan): PieceSpan => (warp ? { ...piece, span: narrowestSpan(piece.span, warp) } : piece)
  const west = widest(plainWest)
  const east = widest(plainEast)
  // Top of the roof over one side: at the distance d, or with roof points at a world point.
  const roofOver = (piece: PieceSpan, d: number, x: number, z: number) => {
    if (!warp) return roofSeatAt(piece.span, style, d)
    const plain = spans.find((s) => s.placement === piece.placement)!.span
    const { d: source, up } = warp.over(plain).source(x, z)
    return roofSeatAt(plain, style, source) + up
  }
  const halfWidth = field.width / 2

  // Distance from the field line to the roof edges, in the middle of each side (an oval bulges out there).
  const outAt = (piece: PieceSpan, d: number) => pointAtFraction(sectionPlan(piece.placement, layout, field).path(d), 0.5).point[1]
  const westFront = -(halfWidth + outAt(west, west.span.dFront))
  const eastFront = halfWidth + outAt(east, east.span.dFront)
  const westBack = -(halfWidth + outAt(west, west.span.dBack + BACK_WALL_THICKNESS))
  const eastBack = halfWidth + outAt(east, east.span.dBack + BACK_WALL_THICKNESS)

  // The opening along X: up to the roofs behind the goals, if there are any.
  const ends = spans.filter((piece) => isSide(piece, 'north') || isSide(piece, 'south')).map(widest)
  const halfX = field.length / 2 + (ends.length > 0 ? Math.min(...ends.map((piece) => piece.span.dFront)) : 0) + PANEL_OVERLAP

  // Rails above every roof (the arch and the membrane ribs included).
  const railY = Math.max(...spans.map((piece) => roofTopHeight(piece.span, style) + (warp ? warpRise(warp, piece.span) : 0))) + RAIL_CLEARANCE
  const panelY = railY + RAIL_HEIGHT

  // Panels, closed: they meet in the middle of the opening.
  const z0 = westFront - PANEL_OVERLAP
  const z1 = eastFront + PANEL_OVERLAP
  const middle = (z0 + z1) / 2
  const panelLength = middle - z0
  // Open: each panel goes back over its side's roof.
  const slide: [number, number] = [-(panelLength + PANEL_OVERLAP), panelLength + PANEL_OVERLAP]
  const railStart = Math.min(westBack, z0 + slide[0])
  const railEnd = Math.max(eastBack, z1 + slide[1])

  const panels: [TriangleBuilder, TriangleBuilder] = [new TriangleBuilder(), new TriangleBuilder()]
  const ribs: [TriangleBuilder, TriangleBuilder] = [new TriangleBuilder(), new TriangleBuilder()]
  const ranges: [number, number][] = [
    [z0, middle],
    [middle, z1],
  ]
  ranges.forEach(([a, b], i) => {
    cuboid(panels[i], -halfX, halfX, panelY, panelY + PANEL_THICKNESS, a, b)
    const count = Math.max(1, Math.round((2 * halfX) / PANEL_RIB_SPACING))
    for (let k = 0; k <= count; k++) {
      const x = -halfX + (2 * halfX * k) / count
      const x0 = Math.max(-halfX, x - RIB / 2)
      const x1 = Math.min(halfX, x + RIB / 2)
      cuboid(ribs[i], x0, x1, panelY + PANEL_THICKNESS, panelY + PANEL_THICKNESS + RIB, a, b)
    }
  })

  // Skirts: from the bottom of the closed panels down onto the roof under each edge.
  const skirts = new TriangleBuilder()
  const t = SKIRT_THICKNESS
  // A skirt along one edge, from a to b (x, z), `thick` meters wide toward the middle: in one piece on the
  // plain roof, in short ones that follow the roof when it has points.
  const skirt = (piece: PieceSpan, d: number, a: PlanPoint, b: PlanPoint, thick: PlanPoint) => {
    const count = warp ? Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / ROOF_WARP_STEP) : 1
    const at = (k: number): PlanPoint => [a[0] + ((b[0] - a[0]) * k) / count, a[1] + ((b[1] - a[1]) * k) / count]
    for (let k = 0; k < count; k++) {
      const p = at(k)
      const q = at(k + 1)
      const bottom = Math.min(roofOver(piece, d, ...p), roofOver(piece, d, ...q)) - SKIRT_TUCK
      const xs = [p[0], q[0], q[0] + thick[0]]
      const zs = [p[1], q[1], q[1] + thick[1]]
      cuboid(skirts, Math.min(...xs), Math.max(...xs), bottom, panelY, Math.min(...zs), Math.max(...zs))
    }
  }
  // Long edges (west and east): over the side roofs, PANEL_OVERLAP behind their front edge.
  skirt(west, west.span.dFront + PANEL_OVERLAP, [-halfX, z0], [halfX, z0], [0, t])
  skirt(east, east.span.dFront + PANEL_OVERLAP, [-halfX, z1], [halfX, z1], [0, -t])
  // Short edges (north and south): only where there is a roof behind that goal.
  for (const [side, sign] of [['north', 1], ['south', -1]] as const) {
    const end = ends.find((piece) => isSide(piece, side))
    if (!end) continue
    const x = sign * halfX
    skirt(end, halfX - field.length / 2, [x, z0], [x, z1], [-sign * t, 0])
  }

  // Rails: two long trusses along Z, with legs down onto the side roofs (front and back of each).
  const rails = new TriangleBuilder()
  const railX = field.length / 2 - RAIL_INSET
  for (const x of [-railX, railX]) {
    cuboid(rails, x - RAIL_WIDTH / 2, x + RAIL_WIDTH / 2, railY, railY + RAIL_HEIGHT, railStart, railEnd)
    // With roof points, each leg stands on the roof under it.
    const foot = (piece: PieceSpan, plain: number, z: number) => (warp ? roofOver(piece, 0, x, z) - roofThickness(style) : plain)
    const legs: [number, number][] = [
      [westFront, foot(west, west.span.heightFront, westFront)],
      [westBack, foot(west, west.span.heightBack, westBack)],
      [eastFront, foot(east, east.span.heightFront, eastFront)],
      [eastBack, foot(east, east.span.heightBack, eastBack)],
    ]
    for (const [z, bottom] of legs) cuboid(rails, x - LEG / 2, x + LEG / 2, bottom, railY, z - LEG / 2, z + LEG / 2)
  }

  return {
    rails: rails.build(),
    panels: [panels[0].build(), panels[1].build()],
    ribs: [ribs[0].build(), ribs[1].build()],
    skirts: skirts.build(),
    slide,
    top: panelY + PANEL_THICKNESS + RIB,
    reachZ: Math.max(-railStart, railEnd),
  }
}
