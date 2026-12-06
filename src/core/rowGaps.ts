// The gaps in the rows of a section: where seats are removed for something else.
// Pure function, used by capacity AND seat drawing, so the seats drawn always match capacity.
//   - TV booths (phase 11): middle of the back rows of the main side (broadcastGap)
//   - dressing-room tunnel (phase 13): middle of the front rows where it comes out (tunnelGap)

import { type BroadcastTier, broadcastGap } from './broadcastGeometry'
import type { RowGap } from './seating'
import type { SectionPlacement } from './spec'
import { type TunnelTier, tunnelGap } from './tunnelGeometry'

export function sectionRowGaps(tier: BroadcastTier & TunnelTier, placement: SectionPlacement): RowGap[] {
  return [broadcastGap(tier, placement), tunnelGap(tier, placement)].filter((gap): gap is RowGap => gap !== undefined)
}
