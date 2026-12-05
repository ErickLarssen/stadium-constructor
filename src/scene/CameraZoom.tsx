// Smooth zoom for the "+" and "−" buttons: the camera glides closer or farther
// along the line to the point it looks at, over a fraction of a second.

import { useFrame, useThree } from '@react-three/fiber'
import { useEffect, useRef } from 'react'
import { Vector3 } from 'three'
import { zoomDistance } from '../core/cameraFraming'
import { useCameraStore } from '../store/useCameraStore'

/** The parts of drei's OrbitControls used here. */
interface OrbitControlsLike {
  target: Vector3
  minDistance: number
  maxDistance: number
  update: () => void
}

/** How fast the glide is: higher = faster (about 0.3 s to arrive). */
const GLIDE_SPEED = 10

export default function CameraZoom() {
  const zoomRequest = useCameraStore((state) => state.zoomRequest)
  const getScene = useThree((state) => state.get)
  /** Distance the camera is gliding to (null = not moving). */
  const goal = useRef<number | null>(null)
  const offset = useRef(new Vector3())

  // A click: start from where the camera is now (or where it was already going).
  useEffect(() => {
    if (!zoomRequest) return
    const { camera, controls } = getScene()
    const orbit = controls as unknown as OrbitControlsLike | null
    if (!orbit) return
    const current = goal.current ?? camera.position.distanceTo(orbit.target)
    goal.current = zoomDistance(current, zoomRequest.direction, orbit.minDistance, orbit.maxDistance)
  }, [zoomRequest, getScene])

  useFrame((_, delta) => {
    if (goal.current === null) return
    const { camera, controls } = getScene()
    const orbit = controls as unknown as OrbitControlsLike | null
    if (!orbit) return
    const direction = offset.current.copy(camera.position).sub(orbit.target)
    const current = direction.length()
    // Move a fraction of the remaining way each frame (smooth, same speed at any fps).
    let next = current + (goal.current - current) * Math.min(1, delta * GLIDE_SPEED)
    if (Math.abs(goal.current - next) < 0.05) {
      next = goal.current
      goal.current = null
    }
    camera.position.copy(orbit.target).add(direction.setLength(next))
    orbit.update()
  })

  return null
}
