// The boxes (camarotes) of one section: floor, walls and dividers, the glass front and,
// for the balcony style, the parapet. Drawn inside the Stand's group (same local frame).
// It only draws: the shapes come from core/boxGeometry.ts.
// Geometry is rebuilt only when the band, the section or the field change, and old geometry is disposed.

import { useEffect, useMemo } from 'react'
import { type BoxParts, buildSectionBoxParts } from '../core/boxGeometry'
import type { PlanLayout } from '../core/sectionPlan'
import type { SectionPlacement, StadiumSpec } from '../core/spec'
import type { BoxBand } from '../core/tierLayout'
import type { StepTier } from '../core/standGeometry'
import { toBufferGeometry } from './toBufferGeometry'

const ROOM_COLOR = '#8f8a82'
const GLASS_COLOR = '#9ec9e2'

interface BoxesProps {
  placement: SectionPlacement
  band: BoxBand
  field: StadiumSpec['field']
  layout: PlanLayout
  /** Club secondary color: the balcony parapet (like the front wall of the stands). */
  parapetColor: string
  /** The tier as it is at this section (a corner ramp moves the boxes onto it, phase 26). */
  tier?: StepTier
}

export default function Boxes({ placement, band, field, layout, parapetColor, tier }: BoxesProps) {
  const data = useMemo(() => buildSectionBoxParts(placement, band, field, layout, tier), [placement, band, field, layout, tier])
  return <BoxPartsMeshes data={data} parapetColor={parapetColor} />
}

/** The meshes of boxes (also the stacked floors of a "paredão de camarotes", BoxWall.tsx). */
export function BoxPartsMeshes({ data, parapetColor }: { data: BoxParts; parapetColor: string }) {
  const parts = useMemo(
    () => ({
      room: toBufferGeometry(data.room),
      glass: toBufferGeometry(data.glass),
      parapet: data.parapet.positions.length > 0 ? toBufferGeometry(data.parapet) : null,
    }),
    [data],
  )
  useEffect(
    () => () => {
      parts.room.dispose()
      parts.glass.dispose()
      parts.parapet?.dispose()
    },
    [parts],
  )

  return (
    <>
      <mesh geometry={parts.room}>
        <meshLambertMaterial color={ROOM_COLOR} />
      </mesh>
      {/* Glass: see-through, and drawn after the solid parts (depthWrite off) so the rooms show behind it. */}
      <mesh geometry={parts.glass} renderOrder={1}>
        <meshLambertMaterial color={GLASS_COLOR} transparent opacity={0.45} depthWrite={false} />
      </mesh>
      {parts.parapet && (
        <mesh geometry={parts.parapet}>
          <meshLambertMaterial color={parapetColor} />
        </mesh>
      )}
    </>
  )
}
