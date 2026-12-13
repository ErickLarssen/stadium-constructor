// The LED facade (core/ledFacade.ts gives the shape; ledFacadeMaterial.ts draws the pattern).
// One mesh; per frame only the time and the day/night glow change.

import { useFrame } from '@react-three/fiber'
import { useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, type ShaderMaterial } from 'three'
import { buildLedFacade, DAY_GLOW, NIGHT_GLOW } from '../core/ledFacade'
import { QUALITY } from '../core/quality'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { crestColors } from '../core/crest'
import { crestTexture } from './crestTexture'
import { createLedFacadeMaterial, setLedCrest, setLedFacade } from './ledFacadeMaterial'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'

export default function LedFacade() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const lighting = useStadiumStore((state) => state.spec.lighting)
  // With a facade style, the LED goes outside its pieces.
  const facade = useStadiumStore((state) => state.spec.facade)
  const site = useStadiumStore((state) => state.spec.site)
  const decoration = useStadiumStore((state) => state.spec.decoration)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const crest = useStadiumStore((state) => state.spec.crest)
  const crestImage = useCrestImageStore((state) => state.image)
  const crestMap = useMemo(
    () => (crest?.led ? crestTexture(crest, crestColors(crest, colors), { width: 512, height: 512, background: null, fill: 1, image: crestImage }) : null),
    [crest, colors, crestImage],
  )
  useEffect(() => () => crestMap?.dispose(), [crestMap])

  const geometry = useMemo(() => {
    const mesh = buildLedFacade({ tiers, field, layout, roof, lighting, facade, decoration, site })
    if (mesh.positions.length === 0) return null
    const built = toBufferGeometry(mesh)
    built.setAttribute('height', new BufferAttribute(mesh.heights, 1))
    built.setAttribute('crest', new BufferAttribute(mesh.crest, 4))
    return built
  }, [tiers, field, layout, roof, lighting, facade, decoration, site])
  useEffect(() => () => geometry?.dispose(), [geometry])

  const material = useMemo(() => createLedFacadeMaterial(), [])
  useEffect(() => () => material.dispose(), [material])
  const materialRef = useRef<ShaderMaterial>(null)
  const pattern = lighting?.facade?.pattern
  // The fine grid of LED dots is left out in low quality.
  const dotted = useViewStore((state) => QUALITY[state.quality].ledDots)

  useEffect(() => {
    if (materialRef.current && pattern) setLedFacade(materialRef.current, pattern, colors.primary, colors.secondary)
  }, [pattern, colors.primary, colors.secondary, geometry])
  useEffect(() => {
    if (materialRef.current) setLedCrest(materialRef.current, crestMap)
  }, [crestMap, geometry])

  useFrame(({ clock }) => {
    const current = materialRef.current
    if (!current) return
    current.uniforms.seconds.value = clock.elapsedTime
    current.uniforms.glow.value = DAY_GLOW + (NIGHT_GLOW - DAY_GLOW) * nightAmount.current
    current.uniforms.dotted.value = dotted ? 1 : 0
  })

  if (!geometry) return null
  return (
    <mesh geometry={geometry}>
      <primitive object={material} ref={materialRef} attach="material" />
    </mesh>
  )
}
