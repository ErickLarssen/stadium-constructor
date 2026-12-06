// The club crest painted on top of the roof over the main side (core/roofCrest.ts says where),
// for the views from the sky. One flat textured square, tilted like the roof.

import { useEffect, useMemo } from 'react'
import { DoubleSide, Euler, Quaternion } from 'three'
import { crestColors } from '../core/crest'
import { roofCrest } from '../core/roofCrest'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { crestTexture } from './crestTexture'

export default function RoofCrest() {
  const crest = useStadiumStore((state) => state.spec.crest)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const image = useCrestImageStore((state) => state.image)
  const show = crest?.roof === true

  const place = useMemo(() => (show ? roofCrest({ tiers, field, layout, roof }) : null), [show, tiers, field, layout, roof])
  const map = useMemo(
    () => (show && crest ? crestTexture(crest, crestColors(crest, clubColors), { width: 1024, height: 1024, background: null, fill: 1, image }) : null),
    [show, crest, clubColors, image],
  )
  useEffect(() => () => map?.dispose(), [map])

  // Flat, top of the picture to +z (the field) and its right to -x, read from over the west side;
  // then tilted up toward the field like the roof.
  const quaternion = useMemo(() => {
    const flat = new Quaternion().setFromEuler(new Euler(-Math.PI / 2, 0, Math.PI))
    return new Quaternion().setFromEuler(new Euler(-(place?.tilt ?? 0), 0, 0)).multiply(flat)
  }, [place])

  if (!place || !map) return null
  return (
    <mesh position={place.center} quaternion={quaternion}>
      <planeGeometry args={[place.size, place.size]} />
      <meshLambertMaterial map={map} transparent alphaTest={0.05} side={DoubleSide} />
    </mesh>
  )
}
