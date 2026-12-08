// Whether the list of templates ("Novo estádio") is open. Screen state only: not part of the stadium.

import { create } from 'zustand'

interface TemplatePickerState {
  open: boolean
  show: () => void
  close: () => void
}

export const useTemplatePickerStore = create<TemplatePickerState>()((set) => ({
  open: false,
  show: () => set({ open: true }),
  close: () => set({ open: false }),
}))
