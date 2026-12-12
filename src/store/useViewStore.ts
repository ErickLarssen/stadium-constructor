// How the stadium is being looked at (phase 16): day or night, and the graphics quality.
// Screen state only, like the camera buttons: not part of the stadium, the link or the undo
// history. Night always starts off; the quality is remembered by this browser.

import { create } from 'zustand'
import { parseQuality, type Quality } from '../core/quality'

const QUALITY_KEY = 'construtor-estadios:qualidade'

function storedQuality(): Quality {
  try {
    return parseQuality(localStorage.getItem(QUALITY_KEY))
  } catch {
    return parseQuality(null)
  }
}

/** What the seats show (phase 24): their normal colors, or a map (the view quality or who gets wet in the rain). */
export type SeatMap = 'off' | 'view' | 'rain'

interface ViewState {
  night: boolean
  toggleNight: () => void
  setNight: (night: boolean) => void
  quality: Quality
  setQuality: (quality: Quality) => void
  /** Map painted on the seats; starts off and is not remembered. */
  seatMap: SeatMap
  setSeatMap: (seatMap: SeatMap) => void
  /** Free plan (phase 28, step 2): the control points are shown and can be dragged. Not remembered. */
  editingCurve: boolean
  setEditingCurve: (editing: boolean) => void
  /** Roof points (phase 30, step 2): shown on the roof and draggable. Not remembered; never at the same time as the curve. */
  editingRoof: boolean
  setEditingRoof: (editing: boolean) => void
}

export const useViewStore = create<ViewState>()((set) => ({
  night: false,
  toggleNight: () => set((state) => ({ night: !state.night })),
  setNight: (night) => set({ night }),
  quality: storedQuality(),
  seatMap: 'off',
  setSeatMap: (seatMap) => set({ seatMap }),
  editingCurve: false,
  setEditingCurve: (editingCurve) => set(editingCurve ? { editingCurve, editingRoof: false } : { editingCurve }),
  editingRoof: false,
  setEditingRoof: (editingRoof) => set(editingRoof ? { editingRoof, editingCurve: false } : { editingRoof }),
  setQuality: (quality) => {
    try {
      localStorage.setItem(QUALITY_KEY, quality)
    } catch {
      // Private mode or storage full: it still works for this visit.
    }
    set({ quality })
  },
}))
