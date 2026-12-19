// "Câmera sentada" (phase 24, step 4): which seat the user is sitting on.
// Screen state only: not part of the stadium, the link or the undo history.
// Phase 43: the arrow keys walk to the neighbour seat (core/seatWalk.ts).

import { create } from 'zustand'
import type { ChosenSeat } from '../core/seatCamera'
import { findSeat, nextSeat, stadiumSeats, type StadiumSeats, type WalkDirection } from '../core/seatWalk'
import type { StadiumSpec } from '../core/spec'
import { useCameraStore } from './useCameraStore'
import { useStadiumStore } from './useStadiumStore'

interface SeatViewState {
  /** Waiting for a click on a seat (after the 💺 button). */
  picking: boolean
  /** The seat the camera is on, or null (general view). */
  seat: ChosenSeat | null
  /**
   * Phase 43: the last seat change came from an arrow key, so the camera keeps looking the same way.
   * A clicked seat (or a seat moved by an edit) looks at the field again.
   */
  keepHead: boolean
  startPicking: () => void
  cancelPicking: () => void
  sit: (seat: ChosenSeat) => void
  /** Phase 43: sits on the neighbour seat in that direction; does nothing when there is none. */
  move: (direction: WalkDirection) => void
  /** Back to the general view (frames the whole stadium again). */
  standUp: () => void
}

/** The seats of the last stadium walked on: made again only when the stadium changes. */
let walked: { spec: StadiumSpec; seats: StadiumSeats } | null = null
function seatsOf(spec: StadiumSpec): StadiumSeats {
  if (walked?.spec !== spec) walked = { spec, seats: stadiumSeats(spec) }
  return walked.seats
}

export const useSeatViewStore = create<SeatViewState>()((set, get) => ({
  picking: false,
  seat: null,
  keepHead: false,
  startPicking: () => set({ picking: true }),
  cancelPicking: () => set({ picking: false }),
  sit: (seat) => set({ seat, picking: false, keepHead: false }),
  move: (direction) => {
    const { seat } = get()
    if (!seat) return
    const { spec } = useStadiumStore.getState()
    const all = seatsOf(spec)
    const here = findSeat(all, seat)
    const next = here && nextSeat(all, here, direction, spec.field)
    if (!next) return
    const { level: _level, lastRow: _lastRow, ...chosen } = next
    set({ seat: chosen, picking: false, keepHead: true })
  },
  standUp: () => {
    const wasSeated = get().seat !== null
    set({ seat: null, picking: false, keepHead: false })
    if (wasSeated) useCameraStore.getState().frameStadium()
  },
}))
