// A "paredão de camarotes" (phase 26): floors of boxes stacked behind a straight side.
// It only draws: the shapes come from core/boxWall.ts. Rebuilt only when the wall or the field change.

import { useEffect, useMemo } from 'react'
import { buildBoxWallParts, type PlacedBoxWall } from '../core/boxWall'
import type { StadiumSpec } from '../core/spec'
import { sectionTransform } from '../core/standGeometry'
import { BoxPartsMeshes } from './Boxes'
import { toBufferGeometry } from './toBufferGeometry'

interface BoxWallProps {
  placed: PlacedBoxWall
  field: StadiumSpec['field']
  /** Club secondary color: the balcony parapets (like the boxes between tiers). */
  parapetColor: string
  /** Club primary color: the outside of the wall (like the back wall of the stands). */
  shellColor: string
}

export default function BoxWall({ placed, field, parapetColor, shellColor }: BoxWallProps) {
  const transform = useMemo(() => sectionTransform(placed.placement, field), [placed.placement, field])
  const data = useMemo(() => buildBoxWallParts(placed.wall, placed.path), [placed])
  const shell = useMemo(() => toBufferGeometry(data.shell), [data])
  useEffect(() => () => shell.dispose(), [shell])
  return (
    <group position={transform.position} rotation={[0, transform.rotationY, 0]}>
      <BoxPartsMeshes data={data} parapetColor={parapetColor} />
      <mesh geometry={shell}>
        <meshLambertMaterial color={shellColor} />
      </mesh>
    </group>
  )
}
