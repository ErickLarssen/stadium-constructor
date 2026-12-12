// Everything the outside skin of the stadium depends on (core/facadeSkin.ts), read in one place so
// the facade, the LED, the sign and the decorations always follow the same wall: the stands, or the
// envelope (phase 29). The object only changes when one of these parts changes.

import { useMemo } from 'react'
import type { SkinSpec } from '../core/facadeSkin'
import { useStadiumStore } from '../store/useStadiumStore'

export function useSkinSpec(): SkinSpec {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const envelope = useStadiumStore((state) => state.spec.envelope)
  const exits = useStadiumStore((state) => state.spec.exits)
  const towers = useStadiumStore((state) => state.spec.towers)
  return useMemo(() => ({ tiers, field, layout, roof, envelope, exits, towers }), [tiers, field, layout, roof, envelope, exits, towers])
}
