// The club crest painted on the grass: behind both goal lines, one on each side of each goal
// (core/crest.ts goalEndCrests), and, phase 27 step 6, beside the field along both touchlines
// (core/sideCrests.ts). One textured square drawn with an InstancedMesh, between the grass and the
// white lines. Paint on grass is not quite opaque. The top of each crest points away from the field.

import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { type InstancedMesh, Object3D } from 'three'
import { crestColors, goalEndCrests } from '../core/crest'
import { sideCrests } from '../core/sideCrests'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { crestTexture } from './crestTexture'

/** Between the runoff grass (0) and the lines (0.04). */
const PAINT_Y = 0.03
const PAINT_OPACITY = 0.88

export default function GoalEndCrests() {
  const crest = useStadiumStore((state) => state.spec.crest)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const field = useStadiumStore((state) => state.spec.field)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const layout = useStadiumStore((state) => state.spec.layout)
  const benches = useStadiumStore((state) => state.spec.benches)
  const image = useCrestImageStore((state) => state.image)
  const ends = crest?.goalEnds === true
  const sides = crest?.sides === true
  const show = ends || sides

  // Each place with its turn around Y: flat on the ground the top of the picture points to -z.
  const places = useMemo(
    () => [
      ...(ends ? goalEndCrests(field).map((p) => ({ x: p.x, z: p.z, size: p.size, turn: (-p.end * Math.PI) / 2 })) : []),
      ...(sides ? sideCrests({ tiers, field, layout, benches }).map((p) => ({ x: p.x, z: p.z, size: p.size, turn: p.side === 1 ? Math.PI : 0 })) : []),
    ],
    [ends, sides, field, tiers, layout, benches],
  )
  const map = useMemo(
    () => (show && crest ? crestTexture(crest, crestColors(crest, clubColors), { width: 512, height: 512, background: null, fill: 1, image }) : null),
    [show, crest, clubColors, image],
  )
  useEffect(() => () => map?.dispose(), [map])

  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!mesh.current) return
    const helper = new Object3D()
    places.forEach((place, i) => {
      helper.position.set(place.x, PAINT_Y, place.z)
      // Flat on the ground (top of the picture to -z), then turned: top away from the field.
      helper.rotation.set(-Math.PI / 2, 0, 0)
      helper.rotation.order = 'YXZ'
      helper.rotation.y = place.turn
      helper.scale.set(place.size, place.size, 1)
      helper.updateMatrix()
      mesh.current!.setMatrixAt(i, helper.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }, [places, map])

  if (!map || places.length === 0) return null
  return (
    <instancedMesh key={places.length} ref={mesh} args={[undefined, undefined, places.length]}>
      <planeGeometry args={[1, 1]} />
      <meshLambertMaterial map={map} transparent opacity={PAINT_OPACITY} depthWrite={false} />
    </instancedMesh>
  )
}
