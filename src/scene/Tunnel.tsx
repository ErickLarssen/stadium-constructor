// The dressing-room tunnel where it comes out of the lower tier (core/tunnelGeometry.ts).
// Drawn inside the Stand's group (same local frame). It only draws.

import { useEffect, useMemo } from 'react'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionPlacement, StadiumSpec } from '../core/spec'
import type { ResolvedTier } from '../core/tierLayout'
import { buildSectionTunnelParts } from '../core/tunnelGeometry'
import { toBufferGeometry } from './toBufferGeometry'

const CONCRETE_COLOR = '#a19d94'
const DARK_COLOR = '#161616'

interface TunnelProps {
  placement: SectionPlacement
  tier: ResolvedTier
  field: StadiumSpec['field']
  layout: PlanLayout
  /** Color of the folding tube (the club's primary color). */
  tubeColor: string
}

export default function Tunnel({ placement, tier, field, layout, tubeColor }: TunnelProps) {
  const parts = useMemo(() => {
    const data = buildSectionTunnelParts(placement, tier, field, layout)
    return { concrete: toBufferGeometry(data.concrete), dark: toBufferGeometry(data.dark), tube: toBufferGeometry(data.tube) }
  }, [placement, tier, field, layout])
  useEffect(
    () => () => {
      parts.concrete.dispose()
      parts.dark.dispose()
      parts.tube.dispose()
    },
    [parts],
  )
  return (
    <>
      <mesh geometry={parts.concrete}>
        <meshLambertMaterial color={CONCRETE_COLOR} />
      </mesh>
      <mesh geometry={parts.dark}>
        <meshLambertMaterial color={DARK_COLOR} />
      </mesh>
      <mesh geometry={parts.tube}>
        <meshLambertMaterial color={tubeColor} />
      </mesh>
    </>
  )
}
