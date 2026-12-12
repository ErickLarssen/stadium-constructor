// Floodlights (core/floodlights.ts says where): towers, roof-edge fixtures or the light ring. Masts and heads: one InstancedMesh of boxes;
// lamps: another, whose color goes from grey (off, by day) to bright white (on, at night); a glow
// (points that always face the camera, adding light) around every lamp; and one cone of light
// (spotlight) per tower covering the field and the stands (no shadows). The lamps follow the change between day and night
// frame by frame (nightAmount).

import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import {
  AdditiveBlending,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  CanvasTexture,
  Color,
  type InstancedMesh,
  type MeshBasicMaterial,
  type PointsMaterial,
  type SpotLight,
} from 'three'
import { floodlightIntensity } from '../core/dayNight'
import { buildFloodlights } from '../core/floodlights'
import { QUALITY } from '../core/quality'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { nightAmount } from './nightAmount'
import { toBufferGeometry } from './toBufferGeometry'

const UNIT_BOX = new BoxGeometry(1, 1, 1)
const STEEL_COLOR = '#8d939b'
const LAMP_OFF = new Color('#5d636b')
const LAMP_ON = new Color('#fffbea')
/** Size of the glow around each lamp (meters). */
const GLOW_SIZE = 9
const ROOF_GLOW_SIZE = 4
const BAR_GLOW_SIZE = 5
/** Strength of the single cone from above (lower qualities) compared with one per source. */
const OVERHEAD_BOOST = 1.3

/** A soft round spot, white in the middle and fading out: the glow of a lamp. */
function glowTexture(): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 64
  canvas.height = 64
  const ctx = canvas.getContext('2d')!
  const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32)
  gradient.addColorStop(0, 'rgba(255,250,230,1)')
  gradient.addColorStop(0.25, 'rgba(255,245,215,0.45)')
  gradient.addColorStop(1, 'rgba(255,240,200,0)')
  ctx.fillStyle = gradient
  ctx.fillRect(0, 0, 64, 64)
  return new CanvasTexture(canvas)
}

function useInstanceMatrices(ref: React.RefObject<InstancedMesh | null>, matrices: Float32Array) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, matrices])
}

export default function Floodlights() {
  const facade = useStadiumStore((state) => state.spec.facade)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const lighting = useStadiumStore((state) => state.spec.lighting)
  const towers = useStadiumStore((state) => state.spec.towers)

  // Graphics quality: glow on or off; one cone per source (high) or a single one from above.
  const settings = useViewStore((state) => QUALITY[state.quality])
  const cones = settings.lightPerSource ? null : 'overhead'
  const data = useMemo(() => buildFloodlights({ facade, tiers, field, layout, roof, lighting, towers }), [facade, tiers, field, layout, roof, lighting, towers])
  const glowGeometry = useMemo(() => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(data.glows, 3))
    return geometry
  }, [data])
  useEffect(() => () => glowGeometry.dispose(), [glowGeometry])
  // The light ring (only for that style): a glowing strip under the edge of the roof.
  const strip = useMemo(() => (data.strip.positions.length > 0 ? toBufferGeometry(data.strip) : null), [data])
  useEffect(() => () => strip?.dispose(), [strip])
  const stripMaterial = useRef<MeshBasicMaterial>(null)
  const glowMap = useMemo(() => glowTexture(), [])
  useEffect(() => () => glowMap.dispose(), [glowMap])

  const steelRef = useRef<InstancedMesh>(null)
  const lampRef = useRef<InstancedMesh>(null)
  useInstanceMatrices(steelRef, data.steel)
  useInstanceMatrices(lampRef, data.lamps)

  const lampMaterial = useRef<MeshBasicMaterial>(null)
  const glowMaterial = useRef<PointsMaterial>(null)
  const lights = useRef<(SpotLight | null)[]>([])
  // A handful of numbers per frame (cheap), so new towers or lamps always start right.
  useFrame(() => {
    const amount = nightAmount.current
    if (lampMaterial.current) lampMaterial.current.color.copy(LAMP_OFF).lerp(LAMP_ON, amount)
    if (stripMaterial.current) stripMaterial.current.color.copy(LAMP_OFF).lerp(LAMP_ON, amount)
    if (glowMaterial.current) glowMaterial.current.opacity = amount
    // The single cone from above stands for all of them: brighter.
    const strength = floodlightIntensity(amount) * (cones === 'overhead' ? OVERHEAD_BOOST : 1)
    for (const light of lights.current) if (light) light.intensity = strength
  })

  if (data.sources.length === 0 && !strip) return null
  return (
    <group>
      {strip && (
        <mesh geometry={strip}>
          <meshBasicMaterial ref={stripMaterial} color={LAMP_OFF} toneMapped={false} />
        </mesh>
      )}
      {data.steel.length > 0 && (
        <instancedMesh key={`s${data.steel.length}`} ref={steelRef} args={[UNIT_BOX, undefined, data.steel.length / 16]}>
          <meshLambertMaterial color={STEEL_COLOR} />
        </instancedMesh>
      )}
      {data.lamps.length > 0 && (
        <instancedMesh key={`l${data.lamps.length}`} ref={lampRef} args={[UNIT_BOX, undefined, data.lamps.length / 16]}>
          {/* Lit from inside: not darkened by the scene lights. */}
          <meshBasicMaterial ref={lampMaterial} color={LAMP_OFF} toneMapped={false} />
        </instancedMesh>
      )}
      <points geometry={glowGeometry} visible={settings.glow}>
        <pointsMaterial
          ref={glowMaterial}
          map={glowMap}
          size={lighting?.floodlights === 'towers' ? GLOW_SIZE : lighting?.floodlights === 'bars' ? BAR_GLOW_SIZE : ROOF_GLOW_SIZE}
          sizeAttenuation
          transparent
          opacity={0}
          depthWrite={false}
          blending={AdditiveBlending}
          toneMapped={false}
        />
      </points>
      {/* One cone of light per source (tower head or middle of a roof side), from it toward the center of the field (the default target). */}
      {(cones === 'overhead' ? (data.overhead ? [data.overhead] : []) : data.sources).map((tower, i) => (
        <spotLight
          key={`${cones}${i}`}
          ref={(light) => {
            lights.current[i] = light
          }}
          position={tower.head}
          angle={tower.spread}
          penumbra={0.3}
          decay={0}
          intensity={0}
        />
      ))}
    </group>
  )
}
