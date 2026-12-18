// Saves a photo of the scene (phase 22) when usePhotoStore asks. The picture is taken right after
// drawing a frame (the canvas is cleared after each frame, so it must be read at once), and
// downloaded as a PNG named after the stadium (core/photoFile.ts). Phase 40: it also lends the same
// drawing, taken at once, to the Gemini click (photoCaptureState). Draws nothing.

import { useFrame, useThree } from '@react-three/fiber'
import { useCallback, useEffect, useRef } from 'react'
import { photoFileName } from '../core/photoFile'
import { usePhotoStore } from '../store/usePhotoStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { photoCaptureState } from './photoCaptureState'
import { photoEffectsState } from './photoEffectsState'

export default function PhotoCapture() {
  const request = usePhotoStore((state) => state.captureRequest)
  const done = useRef(request)
  const { gl, scene, camera } = useThree()
  // With "Acabamento realista", the frame goes through the effects (with the occlusion, phase 38).
  const draw = useCallback(() => {
    if (photoEffectsState.render) photoEffectsState.render()
    else gl.render(scene, camera)
    return gl.domElement.toDataURL('image/png')
  }, [gl, scene, camera])
  useEffect(() => {
    photoCaptureState.capture = draw
    return () => {
      if (photoCaptureState.capture === draw) photoCaptureState.capture = null
    }
  }, [draw])

  // Normal priority (a priority above 0 would stop the automatic drawing of the scene): this frame
  // is drawn here once more and read at once; the normal drawing then goes on as always.
  useFrame(() => {
    if (done.current === request) return
    done.current = request
    const link = document.createElement('a')
    link.href = draw()
    link.download = photoFileName(useStadiumStore.getState().spec.meta.stadiumName, new Date())
    link.click()
  })

  return null
}
