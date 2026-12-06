// The four corner flags (core/cornerFlags.ts): a white post and a small cloth in the club primary
// color, with the club crest on it when there is one. Posts and cloths are InstancedMeshes.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { DoubleSide, type InstancedMesh, Object3D } from 'three'
import { CORNER_FLAG_DROP, CORNER_FLAG_HEIGHT, CORNER_FLAG_WIDTH, CORNER_POST_DIAMETER, cornerFlags } from '../core/cornerFlags'
import { crestColors } from '../core/crest'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { crestTexture } from './crestTexture'

export default function CornerFlags() {
  const field = useStadiumStore((state) => state.spec.field)
  const crest = useStadiumStore((state) => state.spec.crest)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const image = useCrestImageStore((state) => state.image)
  const flags = useMemo(() => cornerFlags(field), [field])

  const map = useMemo(
    () =>
      crestTexture(crest, crest ? crestColors(crest, clubColors) : undefined, {
        width: 256,
        height: Math.round((256 * CORNER_FLAG_DROP) / CORNER_FLAG_WIDTH),
        background: clubColors.primary,
        fill: 0.85,
        image: crest ? image : null,
      }),
    [crest, clubColors, image],
  )
  useEffect(() => () => map.dispose(), [map])

  const posts = useRef<InstancedMesh>(null)
  const cloths = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!posts.current || !cloths.current) return
    const helper = new Object3D()
    flags.forEach((flag, i) => {
      helper.position.set(flag.x, CORNER_FLAG_HEIGHT / 2, flag.z)
      helper.rotation.set(0, 0, 0)
      helper.updateMatrix()
      posts.current!.setMatrixAt(i, helper.matrix)
      // The cloth: a vertical plane hanging from the top, along the outward diagonal.
      helper.position.set(
        flag.x + (flag.dx * CORNER_FLAG_WIDTH) / 2,
        CORNER_FLAG_HEIGHT - CORNER_FLAG_DROP / 2,
        flag.z + (flag.dz * CORNER_FLAG_WIDTH) / 2,
      )
      helper.rotation.set(0, Math.atan2(-flag.dz, flag.dx), 0)
      helper.updateMatrix()
      cloths.current!.setMatrixAt(i, helper.matrix)
    })
    posts.current.instanceMatrix.needsUpdate = true
    cloths.current.instanceMatrix.needsUpdate = true
    posts.current.computeBoundingSphere()
    cloths.current.computeBoundingSphere()
  }, [flags])

  return (
    <group>
      <instancedMesh ref={posts} args={[undefined, undefined, flags.length]}>
        <cylinderGeometry args={[CORNER_POST_DIAMETER / 2, CORNER_POST_DIAMETER / 2, CORNER_FLAG_HEIGHT, 8]} />
        <meshLambertMaterial color="#f4f4f4" />
      </instancedMesh>
      <instancedMesh ref={cloths} args={[undefined, undefined, flags.length]}>
        <planeGeometry args={[CORNER_FLAG_WIDTH, CORNER_FLAG_DROP]} />
        <meshLambertMaterial map={map} side={DoubleSide} />
      </instancedMesh>
    </group>
  )
}
