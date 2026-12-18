// The street lights (phase 39, step 2; core/streetLights.ts): dark steel poles, their arms and heads,
// and a soft pool of warm light on the ground under each head. By day only the poles show; as the night
// comes (nightAmount) the heads glow and the pools fade in. No real lights: a thousand point lights would
// sink the fps, so the light is painted (emissive heads, additive pools; the photo-mode bloom makes the
// heads shine). Four InstancedMeshes (draw calls); the pools are skipped entirely by day. Only draws.

import { useFrame } from '@react-three/fiber'
import { type RefObject, useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BoxGeometry,
  CanvasTexture,
  type InstancedMesh,
  type MeshBasicMaterial,
  type MeshLambertMaterial,
  PlaneGeometry,
  SRGBColorSpace,
} from 'three'
import { computeCapacity } from '../core/capacity'
import { lampMatrices, streetLights } from '../core/streetLights'
import { useStadiumStore } from '../store/useStadiumStore'
import { nightAmount } from './nightAmount'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const POOL_PLANE = new PlaneGeometry(1, 1).rotateX(-Math.PI / 2)
/** The same steel and warm light as the walkway lamps (Entrances.tsx; a look). */
const POLE_COLOR = '#3b4044'
const HEAD_COLOR = '#d9d6cc'
const LAMP_LIGHT = '#ffe2a8'
const LAMP_GLOW = 1.6
/** How strong the pool of light is at full night (a look: visible on the asphalt, not a white stain). */
const POOL_STRENGTH = 0.32
/** Pixels of the pool picture (a soft radial fade; a look). */
const POOL_PIXELS = 64

/** A warm disk that fades to nothing at its edge: brightest under the head. */
function poolTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = canvas.height = POOL_PIXELS
  const g = canvas.getContext('2d')!
  const half = POOL_PIXELS / 2
  const fade = g.createRadialGradient(half, half, 0, half, half, half)
  fade.addColorStop(0, 'rgba(255,226,168,1)')
  fade.addColorStop(0.35, 'rgba(255,214,150,0.55)')
  fade.addColorStop(1, 'rgba(255,200,130,0)')
  g.fillStyle = fade
  g.fillRect(0, 0, POOL_PIXELS, POOL_PIXELS)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  return texture
}

function useMatrices(ref: RefObject<InstancedMesh | null>, matrices: Float32Array) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, matrices])
}

export default function StreetLights() {
  const spec = useStadiumStore((state) => state.spec)
  const pieces = useMemo(() => lampMatrices(streetLights(spec, computeCapacity(spec))), [spec])
  const count = pieces.poles.length / 16
  const poles = useRef<InstancedMesh>(null)
  const arms = useRef<InstancedMesh>(null)
  const heads = useRef<InstancedMesh>(null)
  const pools = useRef<InstancedMesh>(null)
  useMatrices(poles, pieces.poles)
  useMatrices(arms, pieces.arms)
  useMatrices(heads, pieces.heads)
  useMatrices(pools, pieces.pools)
  const texture = useMemo(() => poolTexture(), [])
  useEffect(() => () => texture.dispose(), [texture])
  const headMaterial = useRef<MeshLambertMaterial>(null)
  const poolMaterial = useRef<MeshBasicMaterial>(null)
  // Lit as the night comes (nightAmount, moved by SceneLighting); by day the pools are not drawn at all.
  useFrame(() => {
    const night = nightAmount.current
    if (headMaterial.current) headMaterial.current.emissiveIntensity = night * LAMP_GLOW
    if (poolMaterial.current) poolMaterial.current.opacity = night * POOL_STRENGTH
    if (pools.current) pools.current.visible = night > 0.01
  })
  if (count === 0) return null
  return (
    <group key={count}>
      <instancedMesh ref={poles} args={[UNIT_BOX, undefined, count]}>
        <meshLambertMaterial color={POLE_COLOR} />
      </instancedMesh>
      <instancedMesh ref={arms} args={[UNIT_BOX, undefined, count]}>
        <meshLambertMaterial color={POLE_COLOR} />
      </instancedMesh>
      <instancedMesh ref={heads} args={[UNIT_BOX, undefined, count]}>
        <meshLambertMaterial ref={headMaterial} color={HEAD_COLOR} emissive={LAMP_LIGHT} emissiveIntensity={0} />
      </instancedMesh>
      {/* Light painted on the ground: no shadow, no depth write, added to what is under it. */}
      <instancedMesh ref={pools} args={[POOL_PLANE, undefined, count]} visible={false} renderOrder={1} userData={{ noShadow: true }}>
        <meshBasicMaterial ref={poolMaterial} map={texture} transparent opacity={0} depthWrite={false} blending={AdditiveBlending} toneMapped={false} />
      </instancedMesh>
    </group>
  )
}
