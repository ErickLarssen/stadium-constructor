// "Câmera sentada" (phase 24, step 4): puts the camera in the eyes of the chosen seat.
// Looking around: the orbit controls turn around a point just in front of the eye
// (core/seatCamera.ts), which feels like turning the head. The limits of the controls for the
// seated view are set in StadiumCanvas; leaving frames the whole stadium again (useSeatViewStore).

import { useThree } from '@react-three/fiber'
import { useEffect, useLayoutEffect, useRef } from 'react'
import { seatEye, seatPivot } from '../core/seatCamera'
import { useSeatViewStore } from '../store/useSeatViewStore'
import { useStadiumStore } from '../store/useStadiumStore'

/** The parts of drei's OrbitControls used here. */
interface OrbitControlsLike {
  target: { x: number; y: number; z: number; set: (x: number, y: number, z: number) => void }
  update: () => void
}

export default function SeatCamera() {
  const position = useSeatViewStore((state) => state.seat?.position)
  const controlsReady = useThree((state) => state.controls !== null)
  const getScene = useThree((state) => state.get)
  const x = position?.[0]
  const y = position?.[1]
  const z = position?.[2]

  useLayoutEffect(() => {
    if (!controlsReady || x === undefined || y === undefined || z === undefined) return
    const scene = getScene()
    const controls = scene.controls as unknown as OrbitControlsLike
    const eye = seatEye([x, y, z])
    // Phase 43: walking with the arrows keeps the head turned the same way (the pivot moves with the
    // eye); a clicked seat looks at the field.
    const camera = scene.camera.position
    const looking: [number, number, number] = [controls.target.x - camera.x, controls.target.y - camera.y, controls.target.z - camera.z]
    const keep = useSeatViewStore.getState().keepHead && Math.hypot(...looking) > 1e-9
    const pivot = keep ? seatPivot(eye, [eye[0] + looking[0], eye[1] + looking[1], eye[2] + looking[2]]) : seatPivot(eye)
    scene.camera.position.set(...eye)
    controls.target.set(...pivot)
    controls.update()
  }, [x, y, z, controlsReady, getScene])

  // A whole new stadium (link, template, "Novo estádio"): back to the general view.
  const framingRequest = useStadiumStore((state) => state.framingRequest)
  const first = useRef(true)
  useEffect(() => {
    if (first.current) {
      first.current = false
      return
    }
    useSeatViewStore.getState().standUp()
  }, [framingRequest])

  return null
}
