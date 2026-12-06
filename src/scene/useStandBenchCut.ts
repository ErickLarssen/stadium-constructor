// The benches in the stand (phase 18, step 4) take seats out of the front rows of the west side
// of the lower tier. This hook gives that cut to the stand pieces of that section only, as a
// stable object: the other sections (and other bench edits) do not rebuild anything.

import { useMemo } from 'react'
import { type StandBenchCut, standBenchCut } from '../core/benches'
import type { SectionPlacement } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'

export function useStandBenchCut(tier: { level: number }, placement: SectionPlacement): StandBenchCut | undefined {
  const benches = useStadiumStore((state) => state.spec.benches)
  const applies = tier.level === 0 && placement.kind === 'side' && placement.side === 'west'
  const cut = applies ? standBenchCut(benches) : undefined
  const inner = cut?.inner
  const outer = cut?.outer
  const rows = cut?.rows
  return useMemo(
    () => (inner === undefined || outer === undefined || rows === undefined ? undefined : { inner, outer, rows }),
    [inner, outer, rows],
  )
}
