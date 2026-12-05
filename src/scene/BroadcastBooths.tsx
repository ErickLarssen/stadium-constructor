// The TV broadcast booths and the main camera platform, on the main side (west) of the
// tier that has them. Drawn inside the Stand's group (same local frame).
// It only draws: the shapes come from core/broadcastGeometry.ts.

import { useEffect, useMemo } from 'react'
import { buildSectionBroadcastParts } from '../core/broadcastGeometry'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionPlacement, StadiumSpec } from '../core/spec'
import type { ResolvedTier } from '../core/tierLayout'
import { toBufferGeometry } from './toBufferGeometry'

const STRUCTURE_COLOR = '#d9d8d4'
const GLASS_COLOR = '#7fb2d4'
const CAMERA_COLOR = '#1f1f1f'

interface BroadcastBoothsProps {
  placement: SectionPlacement
  tier: ResolvedTier
  field: StadiumSpec['field']
  layout: PlanLayout
}

export default function BroadcastBooths({ placement, tier, field, layout }: BroadcastBoothsProps) {
  const parts = useMemo(() => {
    const data = buildSectionBroadcastParts(placement, tier, field, layout)
    return {
      structure: toBufferGeometry(data.structure),
      glass: toBufferGeometry(data.glass),
      camera: toBufferGeometry(data.camera),
    }
  }, [placement, tier, field, layout])
  useEffect(
    () => () => {
      parts.structure.dispose()
      parts.glass.dispose()
      parts.camera.dispose()
    },
    [parts],
  )

  return (
    <>
      <mesh geometry={parts.structure}>
        <meshLambertMaterial color={STRUCTURE_COLOR} />
      </mesh>
      <mesh geometry={parts.glass} renderOrder={1}>
        <meshLambertMaterial color={GLASS_COLOR} transparent opacity={0.55} depthWrite={false} />
      </mesh>
      <mesh geometry={parts.camera}>
        <meshLambertMaterial color={CAMERA_COLOR} />
      </mesh>
    </>
  )
}
