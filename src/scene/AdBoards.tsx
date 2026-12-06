// The advertising boards around the field (core/adBoards.ts says where they go).
// Every board is the same shape: one InstancedMesh per text (each text is a texture drawn by
// the browser, no font download) plus one for the backs. LED boards change their ads every
// few seconds by swapping which text each group shows: nothing is rebuilt.

import { useFrame } from '@react-three/fiber'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { BoxGeometry, CanvasTexture, type InstancedMesh, type MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from 'three'
import { BOARD_HEIGHT, boardSlots, LED_INTERVAL, type BoardSlot } from '../core/adBoards'
import { useStadiumStore } from '../store/useStadiumStore'

/** Boards lean back a little, like real ones. */
const TILT = (10 * Math.PI) / 180
/** The bottom of the board, above the grass. */
const LIFT = 0.05
const BACK_DEPTH = 0.12
const BACK_COLOR = '#2a2a2a'
const FACE = new PlaneGeometry(1, 1)
const BACK = new BoxGeometry(1, 1, 1)

/** A text drawn on a board-shaped image (the browser's own font). */
function textTexture(text: string, background: string, color: string, led: boolean): CanvasTexture {
  const canvas = document.createElement('canvas')
  canvas.width = 1024
  canvas.height = Math.round(1024 * (BOARD_HEIGHT / 6))
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  if (led) {
    // A faint grid of LED pixels.
    ctx.fillStyle = 'rgba(0, 0, 0, 0.18)'
    for (let x = 0; x < canvas.width; x += 6) ctx.fillRect(x, 0, 1, canvas.height)
    for (let y = 0; y < canvas.height; y += 6) ctx.fillRect(0, y, canvas.width, 1)
  }
  ctx.fillStyle = color
  ctx.textAlign = 'center'
  ctx.textBaseline = 'middle'
  let size = canvas.height * 0.62
  const font = (s: number) => `bold ${s}px system-ui, "Segoe UI", Arial, sans-serif`
  ctx.font = font(size)
  // Shrink long texts to fit (92% of the board).
  const width = ctx.measureText(text).width
  if (width > canvas.width * 0.92) {
    size *= (canvas.width * 0.92) / width
    ctx.font = font(size)
  }
  ctx.fillText(text, canvas.width / 2, canvas.height / 2 + size * 0.04)
  const texture = new CanvasTexture(canvas)
  texture.colorSpace = SRGBColorSpace
  texture.anisotropy = 8
  return texture
}

/** The matrices of the board faces (and of their backs, a bit behind). */
function boardMatrices(slots: readonly BoardSlot[]) {
  const dummy = new Object3D()
  dummy.rotation.order = 'YXZ'
  const faces = new Float32Array(slots.length * 16)
  const backs = new Float32Array(slots.length * 16)
  slots.forEach((slot, i) => {
    dummy.position.set(slot.x, LIFT + (BOARD_HEIGHT / 2) * Math.cos(TILT), slot.z)
    dummy.rotation.set(-TILT, slot.rotationY, 0)
    dummy.scale.set(slot.length, BOARD_HEIGHT, 1)
    dummy.updateMatrix()
    dummy.matrix.toArray(faces, i * 16)
    dummy.translateZ(-BACK_DEPTH / 2 - 0.005)
    dummy.scale.set(slot.length, BOARD_HEIGHT, BACK_DEPTH)
    dummy.updateMatrix()
    dummy.matrix.toArray(backs, i * 16)
  })
  return { faces, backs }
}

function Instances({ matrices, geometry, children }: { matrices: Float32Array; geometry: BoxGeometry | PlaneGeometry; children: ReactNode }) {
  const count = matrices.length / 16
  const ref = useRef<InstancedMesh | null>(null)
  useEffect(() => {
    const mesh = ref.current
    if (!mesh) return
    mesh.instanceMatrix.array.set(matrices)
    mesh.instanceMatrix.needsUpdate = true
    mesh.computeBoundingSphere()
  }, [matrices])
  return (
    <instancedMesh
      key={count}
      ref={ref}
      args={[geometry, undefined, count]}
    >
      {children}
    </instancedMesh>
  )
}

export default function AdBoards() {
  const boards = useStadiumStore((state) => state.spec.boards)
  const field = useStadiumStore((state) => state.spec.field)
  const tunnel = useStadiumStore((state) => state.spec.tiers.find((tier) => tier.level === 0)?.tunnel?.position ?? null)

  const layout = useMemo(() => {
    if (!boards) return null
    const slots = boardSlots(field, boards.kind, boards.texts.length, tunnel)
    const all = boardMatrices(slots)
    // One group of faces per text (the boards that start with that text).
    const groups = boards.texts.map((_, t) => boardMatrices(slots.filter((slot) => slot.text === t)).faces)
    return { backs: all.backs, groups }
  }, [boards, field, tunnel])

  const shown = useRef(0)
  const textures = useMemo(
    () => boards?.texts.map((text) => textTexture(text, boards.background, boards.textColor, boards.kind === 'led')) ?? [],
    [boards],
  )
  useEffect(() => {
    // New textures start again at turn 0 (each group shows its own text).
    shown.current = 0
    return () => textures.forEach((texture) => texture.dispose())
  }, [textures])

  // LED: every LED_INTERVAL seconds, each group moves on to the next text.
  const materials = useRef<(MeshBasicMaterial | null)[]>([])
  useFrame(({ clock }) => {
    if (boards?.kind !== 'led' || textures.length < 2) return
    const turn = Math.floor(clock.elapsedTime / LED_INTERVAL) % textures.length
    if (turn === shown.current) return
    shown.current = turn
    materials.current.forEach((material, g) => {
      if (material) material.map = textures[(g + turn) % textures.length]
    })
  })

  if (!boards || !layout) return null
  const led = boards.kind === 'led'
  return (
    <group>
      <Instances matrices={layout.backs} geometry={BACK}>
        <meshLambertMaterial color={BACK_COLOR} />
      </Instances>
      {layout.groups.map((matrices, g) =>
        matrices.length === 0 ? null : (
          <Instances key={g} matrices={matrices} geometry={FACE}>
            {led ? (
              // LED: lit from inside (not darkened by the scene lights).
              <meshBasicMaterial
                ref={(material: MeshBasicMaterial | null) => void (materials.current[g] = material)}
                map={textures[g]}
                toneMapped={false}
              />
            ) : (
              <meshLambertMaterial map={textures[g]} />
            )}
          </Instances>
        ),
      )}
    </group>
  )
}
