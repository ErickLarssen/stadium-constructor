// "Câmera sentada" (phase 43, step 2): the arrow keys walk from seat to seat while seated.
// Used by App, so it also works in photo mode (where the seat box is hidden).

import { useEffect } from 'react'
import type { WalkDirection } from '../core/seatWalk'
import { useSeatViewStore } from '../store/useSeatViewStore'

const ARROWS: Record<string, WalkDirection> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'back',
  ArrowDown: 'front',
}

/** The arrow belongs to something else: a text field, a slider, a list, or an open dialog. */
function arrowTakenBy(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  if (target.isContentEditable) return true
  if (['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return true
  return target.closest('[role="dialog"], dialog, [role="listbox"], [role="slider"], [role="radiogroup"]') !== null
}

export function useSeatWalkKeys(): void {
  const seated = useSeatViewStore((state) => state.seat !== null)
  useEffect(() => {
    if (!seated) return
    function onKeyDown(event: KeyboardEvent) {
      const direction = ARROWS[event.key]
      if (!direction || event.altKey || event.ctrlKey || event.metaKey || arrowTakenBy(event.target)) return
      event.preventDefault()
      useSeatViewStore.getState().move(direction)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [seated])
}
