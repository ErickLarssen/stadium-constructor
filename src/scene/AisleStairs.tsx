// The stairs in the aisles of a section (core/aisleStairs.ts): intermediate steps and a yellow
// safety edge on every step. Drawn inside the Stand's group (same local frame). Two
// InstancedMeshes of one unit box: steps and edges. It only draws.

import { useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, type InstancedMesh } from 'three'
import { type AisleStairs as AisleStairsData, instanceCount, sectionAisleStairs } from '../core/aisleStairs'
import type { SeatTier } from '../core/seatLayout'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionSeating } from '../core/seating'
import type { SectionPlacement, StadiumSpec } from '../core/spec'
import { useStandBenchCut } from './useStandBenchCut'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const STEP_COLOR = '#b9b5ac'
const NOSING_COLOR = '#e3b81c'

function BoxInstances({ matrices, color }: { matrices: Float32Array; color: string }) {
  const count = instanceCount(matrices)
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  if (count === 0) return null
  // key: an InstancedMesh has a fixed size, so a new count needs a new mesh.
  return (
    <instancedMesh key={count} ref={ref} args={[UNIT_BOX, undefined, count]}>
      <meshLambertMaterial color={color} />
    </instancedMesh>
  )
}

interface AisleStairsProps {
  placement: SectionPlacement
  tier: SeatTier
  field: StadiumSpec['field']
  layout: PlanLayout
  seating: SectionSeating
}

export default function AisleStairs({ placement, tier, field, layout, seating }: AisleStairsProps) {
  const seatingType = seating.seating
  const tribuneWidth = seating.tribune?.width
  const bench = useStandBenchCut(tier, placement)
  // Rebuilt only when the stand or the seat widths change (not for colors or seat models).
  const stairs = useMemo(
    () =>
      sectionAisleStairs(placement, tier, field, layout, {
        seating: seatingType,
        tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
        bench,
      }),
    [placement, tier, field, layout, seatingType, tribuneWidth, bench],
  )
  return <StairInstances stairs={stairs} />
}

/** The steps and their yellow edges (also used by the new lower ring, scene/FrontRing.tsx). */
export function StairInstances({ stairs }: { stairs: AisleStairsData }) {
  return (
    <>
      <BoxInstances matrices={stairs.steps} color={STEP_COLOR} />
      <BoxInstances matrices={stairs.nosings} color={NOSING_COLOR} />
    </>
  )
}
