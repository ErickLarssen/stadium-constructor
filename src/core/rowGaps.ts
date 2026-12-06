// The gaps in the rows of a section: where seats are removed for something else.
// Pure function, used by capacity AND seat drawing, so the seats drawn always match capacity.
//   - TV booths (phase 11): middle of the back rows of the main side (broadcastGap)
//   - dressing-room tunnel (phase 13): middle of the front rows where it comes out (tunnelGap)
//   - substitutes' benches in the stand (phase 18): two stretches of the front rows of the west
//     side of the lower tier, one each side of the halfway line (benchGaps)

import { type StandBenchCut } from './benches'
import { type BroadcastTier, broadcastGap } from './broadcastGeometry'
import type { RowGap, SectionSeating } from './seating'
import type { SectionPlacement } from './spec'
import { type TunnelTier, tunnelGap } from './tunnelGeometry'

/** A section's seating choices plus, for the stadium, the benches in the stand (if any). */
export type SeatingWithBench = SectionSeating & { bench?: StandBenchCut }

type GapTier = BroadcastTier & TunnelTier & { level?: number }

/**
 * The two benches in the stand: in the section's own plan x (the west side is turned half a
 * turn, so world x is minus plan x; the benches are mirror images, so both signs are the same pair).
 */
export function benchGaps(tier: GapTier, placement: SectionPlacement, cut: StandBenchCut | undefined): RowGap[] {
  if (!cut || tier.level !== 0 || placement.kind !== 'side' || placement.side !== 'west') return []
  const to = tier.setback + cut.rows * tier.rowDepth
  return [
    { from: -Infinity, to, width: 0, x: [cut.inner, cut.outer] },
    { from: -Infinity, to, width: 0, x: [-cut.outer, -cut.inner] },
  ]
}

export function sectionRowGaps(tier: GapTier, placement: SectionPlacement, bench?: StandBenchCut): RowGap[] {
  return [broadcastGap(tier, placement), tunnelGap(tier, placement), ...benchGaps(tier, placement, bench)].filter(
    (gap): gap is RowGap => gap !== undefined,
  )
}
