// "Câmera sentada" (phase 24, step 4): which seat the user is sitting on.
// Screen state only: not part of the stadium, the link or the undo history.

import { create } from 'zustand'
import type { ChosenSeat } from '../core/seatCamera'
import { useCameraStore } from './useCameraStore'

interface SeatViewState {
  /** Waiting for a click on a seat (after the 💺 button). */
  picking: boolean
  /** The seat the camera is on, or null (general view). */
  seat: ChosenSeat | null
  startPicking: () => void
  cancelPicking: () => void
  sit: (seat: ChosenSeat) => void
  /** Back to the general view (frames the whole stadium again). */
  standUp: () => void
}

export const useSeatViewStore = create<SeatViewState>()((set, get) => ({
  picking: false,
  seat: null,
  startPicking: () => set({ picking: true }),
  cancelPicking: () => set({ picking: false }),
  sit: (seat) => set({ seat, picking: false }),
  standUp: () => {
    const wasSeated = get().seat !== null
    set({ seat: null, picking: false })
    if (wasSeated) useCameraStore.getState().frameStadium()
  },
}))
