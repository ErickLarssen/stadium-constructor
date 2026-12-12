// Roof point editor (phase 30, step 2): while "Arrastar na cena" is on, the points of the roof are
// handles on it: the front edge, the eaves and the height. Each one moves along its own line (toward
// the field, outward, up) and stops at the limit of a real roof, with the reason beside it. While
// dragging, only the handles and the edge lines move (the same warp the roof uses, so the preview is
// exact); the roof is rebuilt once, when the handle is let go. Dragging anywhere else turns the camera.

import { Html, Line } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Camera, Color, type InstancedMesh, Object3D, Raycaster, SphereGeometry, Vector2, Vector3 } from 'three'
import type { Vec3 } from '../core/meshBuilder'
import { alongLine, limitRoofMove, roofEdgeLines, type RoofHandle, roofHandles, type RoofLimit, roofMeasure, roofPointsOf, roofSystem } from '../core/roofLimits'
import { moveRoofPoint } from '../core/roofShape'
import { useSeatViewStore } from '../store/useSeatViewStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { ROOF_HANDLE_COLORS, roofLimitText } from '../ui/roofLimitText'

const HANDLE_RADIUS = 1.8
const HANDLE_GEOMETRY = new SphereGeometry(1, 16, 12)
const LIMIT_COLOR = '#e5484d'
/** How near (screen pixels) the pointer must be to a handle to pick it. */
const PICK_PIXELS = 16

/** The handle whose place on the screen is nearest to (x, y), within PICK_PIXELS; null when none is. */
function nearestHandle(handles: readonly RoofHandle[], camera: Camera, rect: DOMRect, x: number, y: number): number | null {
  const at = new Vector3()
  let best: number | null = null
  let bestDistance = PICK_PIXELS
  handles.forEach((handle, i) => {
    at.set(...handle.at).project(camera)
    if (at.z > 1) return
    const distance = Math.hypot(rect.left + ((at.x + 1) / 2) * rect.width - x, rect.top + ((1 - at.y) / 2) * rect.height - y)
    if (distance <= bestDistance) {
      bestDistance = distance
      best = i
    }
  })
  return best
}

export default function RoofPointEditor() {
  const editing = useViewStore((state) => state.editingRoof)
  const setEditing = useViewStore((state) => state.setEditingRoof)
  const seated = useSeatViewStore((state) => state.seat !== null)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const measure = useMemo(() => (editing ? roofMeasure({ tiers, field, layout, roof }) : null), [editing, tiers, field, layout, roof])

  // A stadium left without a roof ends the editing.
  useEffect(() => {
    if (editing && !measure) setEditing(false)
  }, [editing, measure, setEditing])

  // Esc ends the editing.
  useEffect(() => {
    if (!editing) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setEditing(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [editing, setEditing])

  return measure && !seated ? <Handles measure={measure} /> : null
}

interface Drag {
  handle: RoofHandle
  /** Which handle of the list. */
  which: number
  /** How far along its line the pointer picked it. */
  grabbed: number
  value: number
  reason: RoofLimit | null
}

function Handles({ measure }: { measure: NonNullable<ReturnType<typeof roofMeasure>> }) {
  const roof = useStadiumStore((state) => state.spec.roof)
  const setRoofPoint = useStadiumStore((state) => state.setRoofPoint)
  const getScene = useThree((state) => state.get)
  const points = useMemo(() => roofPointsOf({ roof }), [roof])
  const [drag, setDrag] = useState<Drag | null>(null)
  const shown = useMemo(() => (drag ? moveRoofPoint(points, drag.handle.kind, drag.handle.index, drag.value) : points), [points, drag])
  const handles = useMemo(() => roofHandles(measure, shown), [measure, shown])
  const lines = useMemo(() => roofEdgeLines(measure, shown), [measure, shown])

  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!mesh.current) return
    const helper = new Object3D()
    const color = new Color()
    handles.forEach((handle, i) => {
      helper.position.set(...handle.at)
      helper.scale.setScalar(HANDLE_RADIUS * (drag?.which === i ? 1.4 : 1))
      helper.updateMatrix()
      mesh.current!.setMatrixAt(i, helper.matrix)
      mesh.current!.setColorAt(i, color.set(drag?.which === i && drag.reason ? LIMIT_COLOR : ROOF_HANDLE_COLORS[handle.kind]))
    })
    mesh.current.instanceMatrix.needsUpdate = true
    if (mesh.current.instanceColor) mesh.current.instanceColor.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }, [handles, drag])

  // Both listeners are on the window: the press is seen before the camera controls, and a drag goes on
  // outside the handle (and the canvas). Letting go saves the point.
  const active = useRef<Drag | null>(null)
  useEffect(() => {
    const raycaster = new Raycaster()
    const pointer = new Vector2()
    function along(handle: RoofHandle, event: PointerEvent): number | null {
      const { camera, gl } = getScene()
      const rect = gl.domElement.getBoundingClientRect()
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const { origin, direction } = raycaster.ray
      return alongLine(handle.at, handle.direction, origin.toArray() as Vec3, direction.toArray() as Vec3)
    }
    function update(next: Drag | null) {
      active.current = next
      setDrag(next)
    }
    function onDown(event: PointerEvent) {
      const { camera, gl } = getScene()
      if (event.button !== 0 || event.target !== gl.domElement) return
      const still = roofHandles(measure, points)
      const which = nearestHandle(still, camera, gl.domElement.getBoundingClientRect(), event.clientX, event.clientY)
      if (which === null) return
      event.stopPropagation()
      event.preventDefault()
      const handle = still[which]
      update({ handle, which, grabbed: along(handle, event) ?? 0, value: points[handle.kind][handle.index], reason: null })
    }
    function onMove(event: PointerEvent) {
      const now = active.current
      if (!now) return
      const { handle, grabbed } = now
      const to = along(handle, event)
      if (to === null) return
      const asked = points[handle.kind][handle.index] + to - grabbed
      update({ ...now, ...limitRoofMove(measure, points, handle.kind, handle.index, asked) })
    }
    function onUp() {
      const now = active.current
      if (!now) return
      update(null)
      if (now.value !== points[now.handle.kind][now.handle.index]) setRoofPoint(now.handle.kind, now.handle.index, now.value)
    }
    window.addEventListener('pointerdown', onDown, true)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointerdown', onDown, true)
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [getScene, measure, points, setRoofPoint])

  return (
    <>
      {lines.map((line, i) => (
        <Line key={i} points={line} color={i % 2 === 0 ? ROOF_HANDLE_COLORS.inner : ROOF_HANDLE_COLORS.outer} lineWidth={2} depthTest={false} renderOrder={10} />
      ))}
      <instancedMesh ref={mesh} args={[HANDLE_GEOMETRY, undefined, handles.length]} renderOrder={11}>
        <meshBasicMaterial depthTest={false} transparent toneMapped={false} />
      </instancedMesh>
      {drag && (
        <Html position={handles[drag.which].at} style={{ pointerEvents: 'none' }}>
          <div className={`curve-limit${drag.reason ? '' : ' curve-limit--free'}`}>
            {`${drag.value > 0 ? '+' : ''}${drag.value.toLocaleString('pt-BR', { minimumFractionDigits: 1 })} m`}
            {drag.reason && ` · ${roofLimitText(drag.reason, roofSystem(roof))}`}
          </div>
        </Html>
      )}
    </>
  )
}
