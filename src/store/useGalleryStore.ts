// Which gallery of the catalogue is open. Screen state only: not part of the stadium.

import { create } from 'zustand'

export type GalleryKind = 'facade' | 'roof'

interface GalleryState {
  open: GalleryKind | null
  show: (kind: GalleryKind) => void
  close: () => void
}

export const useGalleryStore = create<GalleryState>()((set) => ({
  open: null,
  show: (kind) => set({ open: kind }),
  close: () => set({ open: null }),
}))
