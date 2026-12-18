// Concrete of the new lower ring in front of the oval (phase 35, step 3). Pure functions: no React,
// no three.js. Each row of a section is its own block (the rows have different lengths: the oval cuts
// them), swept along the piece of its leg with the stand sweep of standGeometry.ts:
//   - the front of the first row faces the field (parapet color, like every stand);
//   - the other faces are concrete (treads, risers, row ends, the back of the last rows);
//   - where the back of a row is not covered by the row behind it (the last row, and the ends of a
//     row longer than the one behind), a guard wall PARAPET_HEIGHT high stands on its back edge.

import { PARAPET_HEIGHT, PARAPET_THICKNESS } from './boxGeometry'
import type { FrontRingRow, FrontRingSection } from './frontRing'
import { type MeshData, mergeMeshData, type PlanPath } from './meshBuilder'
import type { SeatLeg } from './sectionPlan'
import type { Tier } from './spec'
import { buildStandPartsAlongPath } from './standGeometry'

/** Straight slices per radian of a corner row (the old corners use 32 for 90°). */
const ARC_SLICES_PER_RADIAN = 32 / (Math.PI / 2)
/** Guard walls shorter than this are left out. */
const MIN_GUARD = 0.05

/** A stretch of a leg: x from..to on a straight side, θ from..to on a corner arc. */
type Span = [number, number]

function legSpan(leg: SeatLeg): Span | null {
  if (leg.kind === 'line') return [leg.start[0], leg.end[0]]
  if (leg.kind === 'arc') return [leg.from, leg.to]
  return null
}

/** The plan path (a function of d) of a stretch of a side (kind 'line') or of a corner (kind 'arc'). */
function spanPath(kind: 'line' | 'arc', [from, to]: Span): PlanPath {
  if (kind === 'line') {
    return (d) => [
      [from, d],
      [to, d],
    ]
  }
  const slices = Math.max(1, Math.ceil((to - from) * ARC_SLICES_PER_RADIAN))
  // Same points as meshBuilder arcPath (r·sin θ, r·cos θ), on the stretch only.
  return (d) =>
    Array.from({ length: slices + 1 }, (_, k): [number, number] => {
      const theta = from + ((to - from) * k) / slices
      return [d * Math.sin(theta), d * Math.cos(theta)]
    })
}

/** `span` minus every span in `cover`: the parts of a row the row behind does not reach. */
export function uncovered(span: Span, cover: readonly Span[]): Span[] {
  let pieces: Span[] = [span]
  for (const [a, b] of cover) {
    pieces = pieces.flatMap(([from, to]) => {
      const out: Span[] = []
      if (a > from) out.push([from, Math.min(to, a)])
      if (b < to) out.push([Math.max(from, b), to])
      return out.filter(([x, y]) => y - x > 1e-9)
    })
  }
  return pieces
}

/** Length of a span along a row at distance d (meters). */
function spanLength(kind: 'line' | 'arc', [from, to]: Span, d: number): number {
  return kind === 'line' ? to - from : (to - from) * d
}

/** One block of concrete: a single row from dStart to dEnd, its tread at `top`, standing on the ground. */
function rowBlock(tier: Tier, dStart: number, top: number, depth: number, path: PlanPath) {
  return buildStandPartsAlongPath(
    { ...tier, rows: 1, setback: dStart, rowDepth: depth, baseHeight: top, rake: 'constant', supportFrom: undefined, boxBand: undefined, groundTo: undefined },
    path,
  )
}

export interface FrontRingParts {
  /** Treads, risers, row ends and backs (concrete color). */
  steps: MeshData
  /** The front of the first row and the guard walls (parapet color). */
  parapet: MeshData
}

/** The concrete of one section of the new ring, in the section's local frame. */
export function buildFrontRingParts(section: FrontRingSection, tier: Tier): FrontRingParts {
  const steps: MeshData[] = []
  const parapet: MeshData[] = []
  const byIndex = new Map<number, FrontRingRow>(section.rows.map((row) => [row.index, row]))
  for (const row of section.rows) {
    const dStart = row.d - tier.rowDepth / 2
    const behind = byIndex.get(row.index + 1)
    const cover = (behind?.legs ?? []).map(legSpan).filter((span): span is Span => span !== null)
    for (const leg of row.legs) {
      const span = legSpan(leg)
      if (!span || leg.kind === 'polyline') continue
      const block = rowBlock(tier, dStart, row.y, tier.rowDepth, spanPath(leg.kind, span))
      steps.push(block.steps, block.backWall)
      ;(row.index === 0 ? parapet : steps).push(block.frontWall)
      // Guard wall on the back edge where no row stands behind.
      for (const open of uncovered(span, cover)) {
        if (spanLength(leg.kind, open, row.dBack) < MIN_GUARD) continue
        const guard = rowBlock(tier, row.dBack - PARAPET_THICKNESS, row.y + PARAPET_HEIGHT, PARAPET_THICKNESS, spanPath(leg.kind, open))
        parapet.push(guard.steps, guard.frontWall, guard.backWall)
      }
    }
  }
  return { steps: mergeMeshData(steps), parapet: mergeMeshData(parapet) }
}
