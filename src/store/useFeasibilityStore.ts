// Feasibility screen state (phase 23): which message is highlighted in the scene (step 2) and the
// "Seguir normas FIFA/UEFA" switch (step 3).
// Screen state only, like the camera buttons: not part of the stadium, the link or the undo history.
// The switch is a preference of this browser (remembered, like the graphics quality) and starts off.

import { create } from 'zustand'
import type { FeasibilityTarget } from '../core/feasibility'

const FOLLOW_NORMS_KEY = 'construtor-estadios:seguir-normas'

function storedFollowNorms(): boolean {
  try {
    return localStorage.getItem(FOLLOW_NORMS_KEY) === 'sim'
  } catch {
    return false
  }
}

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
  /** "Seguir normas FIFA/UEFA": edits that create or worsen a norm warning are refused (useStadiumStore). */
  followNorms: boolean
  setFollowNorms: (on: boolean) => void
}

export const useFeasibilityStore = create<FeasibilityState>()((set) => ({
  highlight: null,
  toggle: (highlight) => set((state) => ({ highlight: state.highlight?.key === highlight.key ? null : highlight })),
  clear: () => set({ highlight: null }),
  followNorms: storedFollowNorms(),
  setFollowNorms: (on) => {
    try {
      localStorage.setItem(FOLLOW_NORMS_KEY, on ? 'sim' : 'nao')
    } catch {
      // Private mode or storage full: it still works for this visit.
    }
    set({ followNorms: on })
  },
}))
