// Railing at the front of one stand (phase 27, step 2): glass, metal or concrete.
// Drawn inside the stand's group (local frame of the section). The posts are one InstancedMesh.
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, DoubleSide, type InstancedMesh, Matrix4 } from 'three'
import { buildRailingParts, POST_MATRIX_SIZE } from '../core/railingGeometry'
import { type PlanLayout, sectionPlan } from '../core/sectionPlan'
import type { RailingStyle, SectionPlacement, StadiumSpec } from '../core/spec'
import type { ResolvedTier } from '../core/tierLayout'
import { tunnelCut } from '../core/tunnelGeometry'
import { toBufferGeometry } from './toBufferGeometry'

const METAL_COLOR = '#8c9198'
const GLASS_COLOR = '#bfd9e6'
const POST_BOX = new BoxGeometry(1, 1, 1)

interface RailingProps {
  style: RailingStyle
  /** A resolved tier (absolute setback and heights), as the stand gets it. */
  tier: ResolvedTier
  placement: SectionPlacement
  field: StadiumSpec['field']
  layout: PlanLayout
  /** Color of the concrete railing (the parapet color). */
  parapetColor: string
}

export default function Railing({ style, tier, placement, field, layout, parapetColor }: RailingProps) {
  const parts = useMemo(() => {
    const path = sectionPlan(placement, layout, field).path
    const data = buildRailingParts(style, tier, path, tunnelCut(tier, placement, path))
    return { panel: toBufferGeometry(data.panel), rails: toBufferGeometry(data.rails), posts: data.posts }
  }, [style, tier, placement, field, layout])
  // Free the old geometries when they are replaced or removed.
  useEffect(
    () => () => {
      parts.panel.dispose()
      parts.rails.dispose()
    },
    [parts],
  )

  const posts = useRef<InstancedMesh>(null)
  const count = parts.posts.length / POST_MATRIX_SIZE
  useLayoutEffect(() => {
    const mesh = posts.current
    if (!mesh) return
    const matrix = new Matrix4()
    for (let i = 0; i < count; i++) {
      matrix.fromArray(parts.posts, i * POST_MATRIX_SIZE)
      mesh.setMatrixAt(i, matrix)
    }
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [parts, count])

  return (
    <>
      {style === 'glass' && (
        <mesh geometry={parts.panel}>
          <meshLambertMaterial color={GLASS_COLOR} transparent opacity={0.35} side={DoubleSide} depthWrite={false} />
        </mesh>
      )}
      {style === 'concrete' && (
        <mesh geometry={parts.panel}>
          <meshLambertMaterial color={parapetColor} />
        </mesh>
      )}
      {style !== 'concrete' && (
        <mesh geometry={parts.rails}>
          <meshLambertMaterial color={METAL_COLOR} />
        </mesh>
      )}
      {count > 0 && (
        // key: a new mesh when the number of posts changes (its size is fixed when created).
        <instancedMesh key={count} ref={posts} args={[POST_BOX, undefined, count]}>
          <meshLambertMaterial color={METAL_COLOR} />
        </instancedMesh>
      )}
    </>
  )
}
