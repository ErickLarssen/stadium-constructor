// Messages shown over the 3D scene (e.g. "Link copiado!").
// Kept apart from useStadiumStore: they are screen state, not part of the stadium,
// so they never go into the save, the link or the undo history.

import { create } from 'zustand'

export interface Notice {
  message: string
  tone: 'info' | 'warning'
  /** Optional button inside the message. */
  action?: { label: string; run: () => void }
  /** Optional link to show in a box (when the browser did not let us copy it). */
  link?: string
  /** Hide by itself after this many milliseconds (omit = stays until closed). */
  autoHideMs?: number
}

interface NoticeState {
  /** Current message, or null. `id` changes with every new message. */
  current: (Notice & { id: number }) | null
  show: (notice: Notice) => void
  dismiss: () => void
}

let nextId = 1

export const useNoticeStore = create<NoticeState>()((set) => ({
  current: null,
  show: (notice) => set({ current: { ...notice, id: nextId++ } }),
  dismiss: () => set({ current: null }),
}))
