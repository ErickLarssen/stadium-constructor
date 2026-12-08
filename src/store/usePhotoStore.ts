// Photo mode (phase 22): whether it is on, and requests to save a photo. Screen state only, like
// day/night: not part of the stadium, the link or the undo history.

import { create } from 'zustand'

interface PhotoState {
  active: boolean
  enter: () => void
  exit: () => void
  /** Goes up by one at each "Salvar foto"; the scene (PhotoCapture) takes the picture. */
  captureRequest: number
  requestCapture: () => void
}

export const usePhotoStore = create<PhotoState>()((set) => ({
  active: false,
  enter: () => set({ active: true }),
  exit: () => set({ active: false }),
  captureRequest: 0,
  requestCapture: () => set((state) => ({ captureRequest: state.captureRequest + 1 })),
}))
