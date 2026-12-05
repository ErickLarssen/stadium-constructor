// Whether the welcome screen is open, and which version of it.
// Screen state only: not part of the stadium.

import { create } from 'zustand'

/** "new" = normal welcome; "shared" = the visitor opened someone's link. */
export type WelcomeVariant = 'new' | 'shared'

interface WelcomeState {
  open: boolean
  variant: WelcomeVariant
  show: (variant: WelcomeVariant) => void
  close: () => void
}

export const useWelcomeStore = create<WelcomeState>()((set) => ({
  open: false,
  variant: 'new',
  show: (variant) => set({ open: true, variant }),
  close: () => set({ open: false }),
}))
