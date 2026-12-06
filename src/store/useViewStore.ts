// How the stadium is being looked at (phase 16): day or night. Screen state only, like the
// camera buttons: not part of the stadium, the link or the undo history. It always starts by day.

import { create } from 'zustand'

interface ViewState {
  night: boolean
  toggleNight: () => void
}

export const useViewStore = create<ViewState>()((set) => ({
  night: false,
  toggleNight: () => set((state) => ({ night: !state.night })),
}))
