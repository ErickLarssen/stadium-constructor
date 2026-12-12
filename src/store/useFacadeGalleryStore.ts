// Whether the facade gallery is open. Screen state only: not part of the stadium.

import { create } from 'zustand'

interface FacadeGalleryState {
  open: boolean
  show: () => void
  close: () => void
}

export const useFacadeGalleryStore = create<FacadeGalleryState>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}))
