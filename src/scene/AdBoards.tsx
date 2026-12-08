// The advertising boards around the field (core/adBoards.ts says where they go).
// Every board is the same shape: one InstancedMesh per text (each text is a texture drawn by
// the browser, no font download) plus one for the backs. LED boards change their ads every
// few seconds by swapping which text each group shows: nothing is rebuilt.

import { useFrame } from '@react-three/fiber'
import { type ReactNode, useEffect, useMemo, useRef } from 'react'
import { BufferAttribute, BufferGeometry, BoxGeometry, CanvasTexture, type InstancedMesh, type MeshBasicMaterial, Object3D, PlaneGeometry, SRGBColorSpace } from 'three'
import { BOARD_HEIGHT, boardSlots, LED_INTERVAL, type BoardSlot } from '../core/adBoards'
import { benchOpenings } from '../core/benches'
import { boxSectionIds } from '../core/boxGeometry'
import { isSectionBuilt, resolvePlanLayout, tierSectionPlan } from '../core/sectionPlan'
import { applyTransform, sectionTransform } from '../core/standGeometry'
import { resolveTiers, tierAt } from '../core/tierLayout'
import { buildStripPanels, hasTierStrip, type StripPanel } from '../core/tierStrips'
import type { StadiumSpec } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'

/**
 * The LED strips of every upper tier, in world coordinates, as one geometry per text group
 * (panel k of the whole stadium starts with text k mod n, like the boards).
 */
function stripGeometries(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout'>, texts: number): BufferGeometry[] {
  const layout = resolvePlanLayout(spec)
  const resolved = resolveTiers(spec.tiers)
  const boxIds = boxSectionIds(resolved, layout)
  const groups: { positions: number[]; normals: number[]; uvs: number[] }[] = Array.from({ length: texts }, () => ({
    positions: [],
    normals: [],
    uvs: [],
  }))
  let k = 0
  for (const tier of resolved) {
    if (!hasTierStrip(tier)) continue
    for (const section of tier.sections) {
      if (!isSectionBuilt(section, layout)) continue
      // Same concrete as the stand draws (boxes change the front wall).
      const own = tierAt(tier, section.placement)
      const stepTier = boxIds.has(section.id) ? own : { ...own, boxBand: undefined }
      const panels: StripPanel[] = buildStripPanels(stepTier, tierSectionPlan(section.placement, own, layout, spec.field).path)
      const transform = sectionTransform(section.placement, spec.field)
      const turn = (x: number, z: number): [number, number] => {
        const p = applyTransform({ ...transform, position: [0, 0, 0] }, [x, 0, z])
        return [p[0], p[2]]
      }
      for (const panel of panels) {
        const group = groups[k++ % texts]
        for (let i = 0; i < panel.positions.length; i += 3) {
          const [x, y, z] = applyTransform(transform, [panel.positions[i], panel.positions[i + 1], panel.positions[i + 2]])
          group.positions.push(x, y, z)
          const [nx, nz] = turn(panel.normals[i], panel.normals[i + 2])
          group.normals.push(nx, panel.normals[i + 1], nz)
        }
        group.uvs.push(...panel.uvs)
      }
    }
  }
  return groups.map((group) => {
    const geometry = new BufferGeometry()
    geometry.setAttribute('position', new BufferAttribute(new Float32Array(group.positions), 3))
    geometry.setAttribute('normal', new BufferAttribute(new Float32Array(group.normals), 3))
    geometry.setAttribute('uv', new BufferAttribute(new Float32Array(group.uvs), 2))
    geometry.computeBoundingSphere()
    return geometry
  })
}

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
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const benches = useStadiumStore((state) => state.spec.benches)
  const strips = boards?.tierStrips === true
  const textCount = boards?.texts.length ?? 0

  // LED strips between tiers: rebuilt only when the stadium or the number of texts changes.
  const stripGroups = useMemo(
    () => (strips && textCount > 0 ? stripGeometries({ tiers, field, layout: layoutSpec }, textCount) : []),
    [strips, textCount, tiers, field, layoutSpec],
  )
  useEffect(() => () => stripGroups.forEach((geometry) => geometry.dispose()), [stripGroups])

  const layout = useMemo(() => {
    if (!boards) return null
    // The technical areas of the benches stay free (phase 18).
    const openings = benchOpenings({ tiers, field, layout: layoutSpec, benches })
    const slots = boardSlots(field, boards.kind, boards.texts.length, tunnel, openings)
    const all = boardMatrices(slots)
    // One group of faces per text (the boards that start with that text).
    const groups = boards.texts.map((_, t) => boardMatrices(slots.filter((slot) => slot.text === t)).faces)
    return { backs: all.backs, groups }
  }, [boards, field, tunnel, tiers, layoutSpec, benches])

  const shown = useRef(0)
  const textures = useMemo(
    () => boards?.texts.map((text) => textTexture(text, boards.background, boards.textColor, boards.kind === 'led')) ?? [],
    [boards],
  )
  // The strips are always LED: with static boards they need their own LED-look textures.
  const stripTextures = useMemo(
    () =>
      !boards || !strips
        ? []
        : boards.kind === 'led'
          ? textures
          : boards.texts.map((text) => textTexture(text, boards.background, boards.textColor, true)),
    [boards, strips, textures],
  )
  useEffect(() => {
    // New textures start again at turn 0 (each group shows its own text).
    shown.current = 0
    return () => {
      textures.forEach((texture) => texture.dispose())
      stripTextures.forEach((texture) => texture.dispose())
    }
  }, [textures, stripTextures])

  // LED: every LED_INTERVAL seconds, each group moves on to the next text.
  // The strips always change.
  const materials = useRef<(MeshBasicMaterial | null)[]>([])
  const stripMaterials = useRef<(MeshBasicMaterial | null)[]>([])
  useFrame(({ clock }) => {
    const led = boards?.kind === 'led'
    if ((!led && !strips) || textures.length < 2) return
    const turn = Math.floor(clock.elapsedTime / LED_INTERVAL) % textures.length
    if (turn === shown.current) return
    shown.current = turn
    if (led) {
      materials.current.forEach((material, g) => {
        if (material) material.map = textures[(g + turn) % textures.length]
      })
    }
    stripMaterials.current.forEach((material, g) => {
      if (material) material.map = stripTextures[(g + turn) % stripTextures.length]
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
      {stripGroups.map((geometry, g) => (
        <mesh key={`strip${g}`} geometry={geometry}>
          <meshBasicMaterial
            ref={(material: MeshBasicMaterial | null) => void (stripMaterials.current[g] = material)}
            map={stripTextures[g]}
            toneMapped={false}
          />
        </mesh>
      ))}
    </group>
  )
}
