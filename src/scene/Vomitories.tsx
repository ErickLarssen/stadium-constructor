// The vomitories of a section (core/vomitoryGeometry.ts): the dark tunnel mouth and the railings
// (the trench itself is cut into the stand concrete by Stand). One unit shape per tier, placed with
// instance matrices (InstancedMesh). Drawn inside the Stand's group (same local frame). It only draws.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import type { BufferGeometry, InstancedMesh } from 'three'
import type { SeatTier } from '../core/seatLayout'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionSeating } from '../core/seating'
import type { SectionPlacement, StadiumSpec } from '../core/spec'
import { buildVomitoryUnit, sectionVomitoryMatrices } from '../core/vomitoryGeometry'
import { toBufferGeometry } from './toBufferGeometry'
import { useStandBenchCut } from './useStandBenchCut'

const DARK_COLOR = '#161616'
const RAIL_COLOR = '#8a8f96'

function UnitInstances({ geometry, matrices, color }: { geometry: BufferGeometry; matrices: Float32Array; color: string }) {
  const count = matrices.length / 16
  const ref = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  return (
    <instancedMesh key={count} ref={ref} args={[geometry, undefined, count]}>
      <meshLambertMaterial color={color} />
    </instancedMesh>
  )
}

interface VomitoriesProps {
  placement: SectionPlacement
  tier: SeatTier
  field: StadiumSpec['field']
  layout: PlanLayout
  seating: SectionSeating
}

export default function Vomitories({ placement, tier, field, layout, seating }: VomitoriesProps) {
  const unit = useMemo(() => {
    const data = buildVomitoryUnit(tier)
    return { dark: toBufferGeometry(data.dark), rails: toBufferGeometry(data.rails) }
  }, [tier])
  useEffect(
    () => () => {
      unit.dark.dispose()
      unit.rails.dispose()
    },
    [unit],
  )
  const seatingType = seating.seating
  const tribuneWidth = seating.tribune?.width
  const bench = useStandBenchCut(tier, placement)
  const matrices = useMemo(
    () =>
      sectionVomitoryMatrices(placement, tier, field, layout, {
        seating: seatingType,
        tribune: tribuneWidth === undefined ? undefined : { width: tribuneWidth },
        bench,
      }),
    [placement, tier, field, layout, seatingType, tribuneWidth, bench],
  )
  if (matrices.length === 0) return null
  return (
    <>
      <UnitInstances geometry={unit.dark} matrices={matrices} color={DARK_COLOR} />
      <UnitInstances geometry={unit.rails} matrices={matrices} color={RAIL_COLOR} />
    </>
  )
}
