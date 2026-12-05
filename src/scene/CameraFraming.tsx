// Moves the camera back (or closer) so the whole stadium fits on screen.
// Runs when the site opens, every time a WHOLE stadium arrives (link, "Novo estádio"...)
// and on the "Ver o estádio inteiro" button; never during small edits. The math is in core/cameraFraming.ts.

import { useThree } from '@react-three/fiber'
import { useLayoutEffect } from 'react'
import type { PerspectiveCamera } from 'three'
import { framingView, stadiumBounds } from '../core/cameraFraming'
import { useCameraStore } from '../store/useCameraStore'
import { useStadiumStore } from '../store/useStadiumStore'

/** The parts of drei's OrbitControls used here. */
interface OrbitControlsLike {
  target: { set: (x: number, y: number, z: number) => void }
  maxDistance: number
  update: () => void
}

export default function CameraFraming() {
  const framingRequest = useStadiumStore((state) => state.framingRequest)
  const frameButtonClicks = useCameraStore((state) => state.frameRequest)
  // The orbit controls register themselves right after mounting: wait for them.
  const controlsReady = useThree((state) => state.controls !== null)
  // Reads camera, controls and screen size at the moment of framing
  // (so resizing the window does not move the camera).
  const getScene = useThree((state) => state.get)

  useLayoutEffect(() => {
    if (!controlsReady) return
    const scene = getScene()
    const camera = scene.camera as PerspectiveCamera
    const controls = scene.controls as unknown as OrbitControlsLike
    const { width, height } = scene.size
    const view = framingView(stadiumBounds(useStadiumStore.getState().spec), camera.fov, width / Math.max(height, 1))
    controls.maxDistance = view.maxDistance
    camera.position.set(...view.position)
    controls.target.set(0, 0, 0)
    controls.update()
  }, [framingRequest, frameButtonClicks, controlsReady, getScene])

  return null
}
