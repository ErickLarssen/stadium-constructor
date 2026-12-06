// The video screens and the 360° LED ring (core/screens.ts says where; screenPicture.ts draws
// the pictures). Every screen shows the same picture: one canvas texture, one InstancedMesh of planes, and one of
// boxes for the cases, frames and cables. The texture is redrawn only when the picture changes
// (once a second for the clock, or when the page turns).

import { useFrame } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef } from 'react'
import { BoxGeometry, BufferAttribute, BufferGeometry, CanvasTexture, type InstancedMesh, type MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from 'three'
import { buildHalo } from '../core/halo'
import { ringLayout, screenLayout, screenPage } from '../core/screens'
import type { StripPanel } from '../core/tierStrips'
import { crestColors } from '../core/crest'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { UNNAMED_STADIUM } from '../ui/labels'
import { drawPicture, drawRingPicture, PICTURE_HEIGHT, PICTURE_WIDTH, RING_PICTURE_HEIGHT, RING_PICTURE_WIDTH } from './screenPicture'
import { toBufferGeometry } from './toBufferGeometry'

const PLANE = new PlaneGeometry(1, 1)
const UNIT_BOX = new BoxGeometry(1, 1, 1)
const STEEL_COLOR = '#2b2e33'
const TRUSS_COLOR = '#9aa0a8'
const EMPTY = new Float32Array(0)

/** One geometry for many LED panels (each shows the whole picture). */
function mergePanels(panels: readonly StripPanel[]): BufferGeometry {
  const merge = (key: 'positions' | 'normals' | 'uvs') => {
    const out = new Float32Array(panels.reduce((sum, panel) => sum + panel[key].length, 0))
    let at = 0
    for (const panel of panels) {
      out.set(panel[key], at)
      at += panel[key].length
    }
    return out
  }
  const geometry = new BufferGeometry()
  geometry.setAttribute('position', new BufferAttribute(merge('positions'), 3))
  geometry.setAttribute('normal', new BufferAttribute(merge('normals'), 3))
  geometry.setAttribute('uv', new BufferAttribute(merge('uvs'), 2))
  geometry.computeBoundingSphere()
  return geometry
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

export default function Screens() {
  const screens = useStadiumStore((state) => state.spec.screens)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const meta = useStadiumStore((state) => state.spec.meta)
  const crest = useStadiumStore((state) => state.spec.crest)
  const crestImage = useCrestImageStore((state) => state.image)
  const crestImageVersion = useCrestImageStore((state) => state.version)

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
    const face = mergePanels(data.panels)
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

  // The halo (core/halo.ts): its screen panels show the same picture as the screens (same
  // texture), plus a dark shell and the truss (InstancedMesh of a unit box).
  const halo = useMemo(() => {
    const data = buildHalo({ screens, tiers, field, layout: layoutSpec, roof })
    if (!data) return null
    return { face: mergePanels(data.panels), shell: toBufferGeometry(data.shell), truss: data.truss }
  }, [screens, tiers, field, layoutSpec, roof])
  useEffect(
    () => () => {
      halo?.face.dispose()
      halo?.shell.dispose()
    },
    [halo],
  )
  const trussRef = useRef<InstancedMesh>(null)
  const haloMaterial = useRef<MeshBasicMaterial>(null)
  useInstanceMatrices(trussRef, halo?.truss ?? EMPTY)
  // The texture is changed through the material (not the memo value itself).
  const material = useRef<MeshBasicMaterial>(null)

  // Redraw when the picture changes: new content or names/colors (now), the clock (every second).
  const drawn = useRef('')
  const content = screens?.content ?? 'score'
  const ringDrawn = useRef('')
  useFrame(({ clock }) => {
    if (layout.slots.length === 0 && !ring && !halo) return
    const seconds = Math.floor(clock.elapsedTime)
    const page = screenPage(content, seconds)
    const info = {
      stadiumName: meta.stadiumName || UNNAMED_STADIUM,
      clubName: meta.clubName,
      primary: meta.colors.primary,
      secondary: meta.colors.secondary,
      crest,
      crestColors: crest ? crestColors(crest, meta.colors) : undefined,
      crestImage: crest ? crestImage : null,
    }
    const key = `${page}|${page === 'score' ? seconds : ''}|${crestImageVersion}|${JSON.stringify(info)}`
    const ringMap = ringMaterial.current?.map
    const ringCtx = (ringMap?.image as HTMLCanvasElement | undefined)?.getContext('2d')
    if (ringMap && ringCtx && key !== ringDrawn.current) {
      ringDrawn.current = key
      drawRingPicture(ringCtx, page, info, seconds)
      ringMap.needsUpdate = true
    }
    if (key === drawn.current) return
    // The screens and the halo share the texture: either material reaches it.
    const map = material.current?.map ?? haloMaterial.current?.map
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
  if (count === 0 && !ring && !halo) return null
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
      {halo && (
        <>
          <mesh geometry={halo.face}>
            {/* The same picture as the screens (the texture is shared). */}
            <meshBasicMaterial ref={haloMaterial} map={picture} toneMapped={false} />
          </mesh>
          <mesh geometry={halo.shell}>
            <meshLambertMaterial color={STEEL_COLOR} />
          </mesh>
          <instancedMesh key={`t${halo.truss.length}`} ref={trussRef} args={[UNIT_BOX, undefined, halo.truss.length / 16]}>
            <meshLambertMaterial color={TRUSS_COLOR} />
          </instancedMesh>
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
