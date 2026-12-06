// The video screens and the 360° LED ring (core/screens.ts says where; screenPicture.ts draws
// the pictures). Every screen shows the same picture: one canvas texture, one InstancedMesh of planes, and one of
// boxes for the cases, frames and cables. The texture is redrawn only when the picture changes
// (once a second for the clock, or when the page turns).

import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, type InstancedMesh, type MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from 'three'
import { ringLayout, screenLayout, screenPage } from '../core/screens'
import { useStadiumStore } from '../store/useStadiumStore'
import { UNNAMED_STADIUM } from '../ui/labels'
import { drawPicture, drawRingPicture, PICTURE_HEIGHT, PICTURE_WIDTH, RING_PICTURE_HEIGHT, RING_PICTURE_WIDTH } from './screenPicture'
import { toBufferGeometry } from './toBufferGeometry'

const PLANE = new PlaneGeometry(1, 1)
const UNIT_BOX = new BoxGeometry(1, 1, 1)
const STEEL_COLOR = '#2b2e33'

function useInstanceMatrices(ref: React.RefObject<InstancedMesh | null>, matrices: Float32Array) {
  useLayoutEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [ref, matrices])
}

export default function Screens() {
  const screens = useStadiumStore((state) => state.spec.screens)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const meta = useStadiumStore((state) => state.spec.meta)

  const layout = useMemo(() => screenLayout({ screens, tiers, field, layout: layoutSpec, roof }), [screens, tiers, field, layoutSpec, roof])
  const faces = useMemo(() => {
    const dummy = new Object3D()
    const out = new Float32Array(layout.slots.length * 16)
    layout.slots.forEach((slot, i) => {
      dummy.position.set(slot.x, slot.y, slot.z)
      dummy.rotation.set(0, slot.rotationY, 0)
      dummy.scale.set(slot.width, slot.height, 1)
      dummy.updateMatrix()
      dummy.matrix.toArray(out, i * 16)
    })
    return out
  }, [layout])

  // One canvas for the picture; it lives as long as the component.
  const picture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = PICTURE_WIDTH
    canvas.height = PICTURE_HEIGHT
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }, [])
  useEffect(() => () => picture.dispose(), [picture])

  // The 360° LED ring: one geometry for all its panels (each shows the whole ring picture) and
  // one for their backs; its own long, low canvas.
  const ring = useMemo(() => {
    const data = ringLayout({ screens, tiers, field, layout: layoutSpec, roof })
    if (data.panels.length === 0) return null
    const merge = (key: 'positions' | 'normals' | 'uvs') => {
      const parts = data.panels.map((panel) => panel[key])
      const out = new Float32Array(parts.reduce((sum, part) => sum + part.length, 0))
      let at = 0
      for (const part of parts) {
        out.set(part, at)
        at += part.length
      }
      return out
    }
    const face = new BufferGeometry()
    face.setAttribute('position', new BufferAttribute(merge('positions'), 3))
    face.setAttribute('normal', new BufferAttribute(merge('normals'), 3))
    face.setAttribute('uv', new BufferAttribute(merge('uvs'), 2))
    face.computeBoundingSphere()
    return { face, back: toBufferGeometry(data.backs) }
  }, [screens, tiers, field, layoutSpec, roof])
  useEffect(
    () => () => {
      ring?.face.dispose()
      ring?.back.dispose()
    },
    [ring],
  )
  const ringPicture = useMemo(() => {
    const canvas = document.createElement('canvas')
    canvas.width = RING_PICTURE_WIDTH
    canvas.height = RING_PICTURE_HEIGHT
    const texture = new CanvasTexture(canvas)
    texture.colorSpace = SRGBColorSpace
    texture.anisotropy = 8
    return texture
  }, [])
  useEffect(() => () => ringPicture.dispose(), [ringPicture])
  const ringMaterial = useRef<MeshBasicMaterial>(null)
  // The texture is changed through the material (not the memo value itself).
  const material = useRef<MeshBasicMaterial>(null)

  // Redraw when the picture changes: new content or names/colors (now), the clock (every second).
  const drawn = useRef('')
  const content = screens?.content ?? 'score'
  const ringDrawn = useRef('')
  useFrame(({ clock }) => {
    if (layout.slots.length === 0 && !ring) return
    const seconds = Math.floor(clock.elapsedTime)
    const page = screenPage(content, seconds)
    const info = {
      stadiumName: meta.stadiumName || UNNAMED_STADIUM,
      clubName: meta.clubName,
      primary: meta.colors.primary,
      secondary: meta.colors.secondary,
    }
    const key = `${page}|${page === 'score' ? seconds : ''}|${JSON.stringify(info)}`
    const ringMap = ringMaterial.current?.map
    const ringCtx = (ringMap?.image as HTMLCanvasElement | undefined)?.getContext('2d')
    if (ringMap && ringCtx && key !== ringDrawn.current) {
      ringDrawn.current = key
      drawRingPicture(ringCtx, page, info, seconds)
      ringMap.needsUpdate = true
    }
    if (key === drawn.current) return
    const map = material.current?.map
    const ctx = (map?.image as HTMLCanvasElement | undefined)?.getContext('2d')
    if (!map || !ctx) return
    drawn.current = key
    drawPicture(ctx, page, info, seconds)
    map.needsUpdate = true
  })

  const faceRef = useRef<InstancedMesh>(null)
  const steelRef = useRef<InstancedMesh>(null)
  useInstanceMatrices(faceRef, faces)
  useInstanceMatrices(steelRef, layout.steel)
  const count = layout.slots.length
  if (count === 0 && !ring) return null
  return (
    <group>
      {ring && (
        <>
          <mesh geometry={ring.face}>
            <meshBasicMaterial ref={ringMaterial} map={ringPicture} toneMapped={false} />
          </mesh>
          <mesh geometry={ring.back}>
            <meshLambertMaterial color={STEEL_COLOR} />
          </mesh>
        </>
      )}
      {count > 0 && (
        <>
          <instancedMesh key={`f${count}`} ref={faceRef} args={[PLANE, undefined, count]}>
            {/* LED: lit from inside (not darkened by the scene lights). */}
            <meshBasicMaterial ref={material} map={picture} toneMapped={false} />
          </instancedMesh>
          <instancedMesh key={`s${layout.steel.length}`} ref={steelRef} args={[UNIT_BOX, undefined, layout.steel.length / 16]}>
            <meshLambertMaterial color={STEEL_COLOR} />
          </instancedMesh>
        </>
      )}
    </group>
  )
}
