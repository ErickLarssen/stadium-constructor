// Which feasibility message is highlighted in the scene (phase 23, step 2).
// Screen state only, like the camera buttons: not part of the stadium, the link or the undo history.

import { create } from 'zustand'
import type { FeasibilityTarget } from '../core/feasibility'

export interface FeasibilityHighlight {
  /** feasibilityKey() of the highlighted message. */
  key: string
  target: FeasibilityTarget
}

interface FeasibilityState {
  highlight: FeasibilityHighlight | null
  /** Highlights this message, or turns the highlight off if it is already the highlighted one. */
  toggle: (highlight: FeasibilityHighlight) => void
  clear: () => void
}

export const useFeasibilityStore = create<FeasibilityState>()((set) => ({
  highlight: null,
  toggle: (highlight) => set((state) => ({ highlight: state.highlight?.key === highlight.key ? null : highlight })),
  clear: () => set({ highlight: null }),
}))
