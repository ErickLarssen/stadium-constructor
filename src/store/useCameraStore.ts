// Requests from the camera buttons (outside the 3D canvas) to the scene (inside it).
// Screen state only: not part of the stadium, the link or the undo history.

import { create } from 'zustand'

export type ZoomDirection = 'in' | 'out'

interface CameraState {
  /** Latest zoom click; `id` changes on every click, even in the same direction. */
  zoomRequest: { direction: ZoomDirection; id: number } | null
  /** Goes up by 1 on every "Ver o estádio inteiro" click. */
  frameRequest: number
  zoom: (direction: ZoomDirection) => void
  frameStadium: () => void
}

export const useCameraStore = create<CameraState>()((set) => ({
  zoomRequest: null,
  frameRequest: 0,
  zoom: (direction) => set((state) => ({ zoomRequest: { direction, id: (state.zoomRequest?.id ?? 0) + 1 } })),
  frameStadium: () => set((state) => ({ frameRequest: state.frameRequest + 1 })),
}))
