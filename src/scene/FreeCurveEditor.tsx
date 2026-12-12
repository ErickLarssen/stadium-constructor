// Free plan editor (phase 28, step 2): while "Editar a curva" is on, the base curve is drawn on the
// ground and its control points are handles to drag. While dragging, only the handle and the line move
// (the same freeCurve the stands use, so the preview is exact); the stands are rebuilt once, when the
// handle is let go (one undo step). The camera does not turn while a handle is dragged.

import { Html, Line } from '@react-three/drei'
import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { type Camera, type InstancedMesh, Object3D, type PerspectiveCamera, Raycaster, SphereGeometry, Vector2, Vector3 } from 'three'
import { framingView, stadiumBounds } from '../core/cameraFraming'
import { defaultFreePoints, type FreeLimit, freeCurve, groundPoint, limitFreeMove, moveFreePoints } from '../core/freePlan'
import { freePlanDepth } from '../core/feasibility'
import { FREE_PLAN_REACH } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'

/** Handles: radius (meters), height above the ground and colors. */
const HANDLE_RADIUS = 2.2
const HANDLE_Y = 1
const LINE_Y = 0.3
const HANDLE_COLOR = '#ffd23f'
const LINE_COLOR = '#ffd23f'
const HANDLE_GEOMETRY = new SphereGeometry(1, 16, 12)
const LIMIT_COLOR = '#e5484d'

/** Why the point stopped (step 4), in plain words. */
function limitText(reason: FreeLimit): string {
  switch (reason) {
    case 'field':
      return 'Mais para dentro, a curva entra no campo.'
    case 'loop':
      return 'Mais para lá, a curva passa por cima do ponto vizinho.'
    case 'bend':
      return 'Mais para lá, a curva dobra demais: as fileiras de trás se cruzariam.'
    case 'reach':
      return `Limite do terreno: ${FREE_PLAN_REACH} m do centro.`
    case 'already':
      return 'A curva já está fora do limite: arraste para consertar.'
  }
}

/** How near (screen pixels) the pointer must be to a handle to pick it. */
const PICK_PIXELS = 16

/** The handle whose screen position is nearest to (x, y), within PICK_PIXELS; null when none is. */
function nearestHandle(points: readonly (readonly [number, number])[], camera: Camera, rect: DOMRect, x: number, y: number): number | null {
  const at = new Vector3()
  let best: number | null = null
  let bestDistance = PICK_PIXELS
  points.forEach(([px, pz], i) => {
    at.set(px, HANDLE_Y, pz).project(camera)
    if (at.z > 1) return
    const sx = rect.left + ((at.x + 1) / 2) * rect.width
    const sy = rect.top + ((1 - at.y) / 2) * rect.height
    const distance = Math.hypot(sx - x, sy - y)
    if (distance <= bestDistance) {
      bestDistance = distance
      best = i
    }
  })
  return best
}

/** The parts of drei's OrbitControls used here. */
interface OrbitControlsLike {
  enabled: boolean
  target: { set: (x: number, y: number, z: number) => void }
  update: () => void
}

export default function FreeCurveEditor() {
  const editing = useViewStore((state) => state.editingCurve)
  const setEditing = useViewStore((state) => state.setEditingCurve)
  const shape = useStadiumStore((state) => state.spec.layout.shape)
  const show = editing && shape === 'free'

  // Leaving the free shape (or undoing back to another one) ends the editing.
  useEffect(() => {
    if (editing && shape !== 'free') setEditing(false)
  }, [editing, shape, setEditing])

  // Esc ends the editing.
  useEffect(() => {
    if (!show) return
    function onKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setEditing(false)
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [show, setEditing])

  return show ? <Handles /> : null
}

function Handles() {
  const field = useStadiumStore((state) => state.spec.field)
  const saved = useStadiumStore((state) => state.spec.layout.free?.points)
  const mirror = useStadiumStore((state) => state.spec.layout.free?.mirror)
  const moveFreePoint = useStadiumStore((state) => state.moveFreePoint)
  const getScene = useThree((state) => state.get)
  const points = useMemo(() => saved ?? defaultFreePoints(field), [saved, field])

  // The point being dragged and where it is now (only on screen until it is let go).
  // reason (step 4): why the point stopped short of the pointer (null: it follows the pointer).
  const [drag, setDrag] = useState<{ index: number; at: [number, number]; reason: FreeLimit | null } | null>(null)
  // The mirror points follow live, with the same function the store uses (step 3).
  const shown = useMemo(() => (drag ? moveFreePoints(points, drag.index, drag.at, mirror) : points), [points, drag, mirror])

  // The curve line, from the same function the stands use.
  const line = useMemo(() => {
    const samples = freeCurve(shown, field).samples
    return [...samples, samples[0]].map(({ p }) => [p[0], LINE_Y, p[1]] as [number, number, number])
  }, [shown, field])

  // Top view of the whole stadium when the editing starts.
  useLayoutEffect(() => {
    const scene = getScene()
    const controls = scene.controls as unknown as OrbitControlsLike | null
    if (!controls) return
    const camera = scene.camera as PerspectiveCamera
    const view = framingView(stadiumBounds(useStadiumStore.getState().spec), camera.fov, scene.size.width / Math.max(scene.size.height, 1))
    // Straight down (a hair off, so the controls keep the north up).
    camera.position.set(0, view.distance, 0.01)
    controls.target.set(0, 0, 0)
    controls.update()
  }, [getScene])

  const mesh = useRef<InstancedMesh>(null)
  useLayoutEffect(() => {
    if (!mesh.current) return
    const helper = new Object3D()
    shown.forEach(([x, z], i) => {
      helper.position.set(x, HANDLE_Y, z)
      helper.scale.setScalar(HANDLE_RADIUS * (drag?.index === i ? 1.3 : 1))
      helper.updateMatrix()
      mesh.current!.setMatrixAt(i, helper.matrix)
    })
    mesh.current.instanceMatrix.needsUpdate = true
    mesh.current.computeBoundingSphere()
  }, [shown, drag])

  // While a point is dragged, the window follows the pointer (it may leave the handle, or the
  // canvas): each move is cast onto the ground; letting go saves the point (one undo step).
  const dragIndex = drag?.index
  useEffect(() => {
    if (dragIndex === undefined) return
    const index = dragIndex
    let last: [number, number] | null = null
    // Step 4: the point stops where the curve would become impossible (same checks as the blocks).
    const start = points[index]
    const spec = useStadiumStore.getState().spec
    const depth = freePlanDepth(spec)
    const raycaster = new Raycaster()
    const pointer = new Vector2()
    function onMove(event: PointerEvent) {
      const { camera, gl } = getScene()
      const rect = gl.domElement.getBoundingClientRect()
      pointer.set(((event.clientX - rect.left) / rect.width) * 2 - 1, -((event.clientY - rect.top) / rect.height) * 2 + 1)
      raycaster.setFromCamera(pointer, camera)
      const { origin, direction } = raycaster.ray
      const at = groundPoint([origin.x, origin.y, origin.z], [direction.x, direction.y, direction.z])
      if (!at) return
      const limited = limitFreeMove(points, index, start, at, mirror, field, depth, FREE_PLAN_REACH)
      last = limited.at
      setDrag({ index, at: limited.at, reason: limited.reason })
    }
    function onUp() {
      const orbit = getScene().controls as unknown as OrbitControlsLike | null
      if (orbit) orbit.enabled = true
      if (last) moveFreePoint(index, last)
      setDrag(null)
    }
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onUp)
    window.addEventListener('pointercancel', onUp)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onUp)
      window.removeEventListener('pointercancel', onUp)
    }
  }, [dragIndex, getScene, moveFreePoint, points, mirror, field])

  // Picking a point: on the screen, the handle nearest to the pointer (within PICK_PIXELS). Done on
  // the window, before the camera controls see the press (the 3D hit test misses the small handles).
  useEffect(() => {
    function onDown(event: PointerEvent) {
      if (event.button !== 0) return
      const { camera, gl } = getScene()
      const rect = gl.domElement.getBoundingClientRect()
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) return
      const index = nearestHandle(points, camera, rect, event.clientX, event.clientY)
      if (index === null) return
      event.stopPropagation()
      event.preventDefault()
      const orbit = getScene().controls as unknown as OrbitControlsLike | null
      if (orbit) orbit.enabled = false
      setDrag({ index, at: points[index], reason: null })
    }
    window.addEventListener('pointerdown', onDown, true)
    return () => window.removeEventListener('pointerdown', onDown, true)
  }, [points, getScene])

  return (
    <>
      <Line points={line} color={LINE_COLOR} lineWidth={2} depthTest={false} renderOrder={10} />
      <instancedMesh
        ref={mesh}
        args={[HANDLE_GEOMETRY, undefined, shown.length]}
        renderOrder={11}
      >
        <meshBasicMaterial color={HANDLE_COLOR} depthTest={false} />
      </instancedMesh>
      {drag?.reason && (
        <>
          {/* The stopped point in red, and why it stopped. */}
          <mesh position={[shown[drag.index][0], HANDLE_Y, shown[drag.index][1]]} scale={HANDLE_RADIUS * 1.45} renderOrder={12} geometry={HANDLE_GEOMETRY}>
            <meshBasicMaterial color={LIMIT_COLOR} depthTest={false} />
          </mesh>
          <Html position={[shown[drag.index][0], HANDLE_Y, shown[drag.index][1]]} style={{ pointerEvents: 'none' }}>
            <div className="curve-limit">{limitText(drag.reason)}</div>
          </Html>
        </>
      )}
    </>
  )
}
