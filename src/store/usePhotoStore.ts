// Photo mode (phase 22): whether it is on, and requests to save a photo. Screen state only, like
// day/night: not part of the stadium, the link or the undo history.

import { create } from 'zustand'
import type { CrowdLevel } from '../core/crowd'
import type { GeminiResult } from '../core/geminiPhoto'
import { defaultFinish } from '../core/photoFinish'
import { defaultShadows } from '../core/photoShadow'
import { useViewStore } from './useViewStore'

interface PhotoState {
  active: boolean
  /** Sunset (step 2): only in photo mode; leaving it brings back the day or night of the editor. */
  sunset: boolean
  setSunset: (sunset: boolean) => void
  /** The crowd (step 3): only drawn in photo mode. Starts full; kept while the page is open. */
  crowd: CrowdLevel
  setCrowd: (crowd: CrowdLevel) => void
  /** Shadows of the sun (step 4): on when entering, except at the low graphics quality. */
  shadows: boolean
  setShadows: (shadows: boolean) => void
  /** "Acabamento realista" (phase 38): realistic materials, ambient occlusion and bloom. On when entering, except at the low quality. */
  finish: boolean
  setFinish: (finish: boolean) => void
  enter: () => void
  exit: () => void
  /** Goes up by one at each "Salvar foto"; the scene (PhotoCapture) takes the picture. */
  captureRequest: number
  requestCapture: () => void
  /** Phase 40: the last "Foto realista no Gemini" (text, file name, whether the copy worked); null = no window. */
  gemini: GeminiResult | null
  setGemini: (gemini: GeminiResult | null) => void
}

export const usePhotoStore = create<PhotoState>()((set) => ({
  active: false,
  enter: () => {
    const quality = useViewStore.getState().quality
    set({ active: true, shadows: defaultShadows(quality), finish: defaultFinish(quality) })
  },
  exit: () => set({ active: false, sunset: false, gemini: null }),
  sunset: false,
  setSunset: (sunset) => set({ sunset }),
  crowd: 'full',
  setCrowd: (crowd) => set({ crowd }),
  shadows: false,
  setShadows: (shadows) => set({ shadows }),
  finish: false,
  setFinish: (finish) => set({ finish }),
  captureRequest: 0,
  requestCapture: () => set((state) => ({ captureRequest: state.captureRequest + 1 })),
  gemini: null,
  setGemini: (gemini) => set({ gemini }),
}))
