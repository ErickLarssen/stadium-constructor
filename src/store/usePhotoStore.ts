// Photo mode (phase 22): whether it is on, and requests to save a photo. Screen state only, like
// day/night: not part of the stadium, the link or the undo history.

import { create } from 'zustand'
import type { CrowdLevel } from '../core/crowd'

interface PhotoState {
  active: boolean
  /** Sunset (step 2): only in photo mode; leaving it brings back the day or night of the editor. */
  sunset: boolean
  setSunset: (sunset: boolean) => void
  /** The crowd (step 3): only drawn in photo mode. Starts full; kept while the page is open. */
  crowd: CrowdLevel
  setCrowd: (crowd: CrowdLevel) => void
  enter: () => void
  exit: () => void
  /** Goes up by one at each "Salvar foto"; the scene (PhotoCapture) takes the picture. */
  captureRequest: number
  requestCapture: () => void
}

export const usePhotoStore = create<PhotoState>()((set) => ({
  active: false,
  enter: () => set({ active: true }),
  exit: () => set({ active: false, sunset: false }),
  sunset: false,
  setSunset: (sunset) => set({ sunset }),
  crowd: 'full',
  setCrowd: (crowd) => set({ crowd }),
  captureRequest: 0,
  requestCapture: () => set((state) => ({ captureRequest: state.captureRequest + 1 })),
}))
