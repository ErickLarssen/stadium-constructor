// A "paredão de camarotes" (phase 26): floors of boxes stacked behind a straight side.
// It only draws: the shapes come from core/boxWall.ts. Rebuilt only when the wall or the field change.

import { useMemo } from 'react'
import { buildBoxWallParts, type PlacedBoxWall } from '../core/boxWall'
import type { StadiumSpec } from '../core/spec'
import { sectionTransform } from '../core/standGeometry'
import { BoxPartsMeshes } from './Boxes'

interface BoxWallProps {
  placed: PlacedBoxWall
  field: StadiumSpec['field']
  /** Club secondary color: the balcony parapets (like the boxes between tiers). */
  parapetColor: string
}

export default function BoxWall({ placed, field, parapetColor }: BoxWallProps) {
  const transform = useMemo(() => sectionTransform(placed.placement, field), [placed.placement, field])
  const data = useMemo(() => buildBoxWallParts(placed.wall, placed.path), [placed])
  return (
    <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
      <BoxPartsMeshes data={data} parapetColor={parapetColor} />
    </group>
  )
}
