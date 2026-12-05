// Auto-save: 1 second after the stadium stops changing, save it in the browser.
// Also saves right away when the page is being closed, so the last change is not lost.

import { useStadiumStore } from '../store/useStadiumStore'
import { type StorageLike, writeSaved } from './localSave'

export const AUTO_SAVE_DELAY_MS = 1000

/** Starts saving the stadium on every change. Returns a function that stops it. */
export function startAutoSave(storage: StorageLike | null, delayMs = AUTO_SAVE_DELAY_MS): () => void {
  let timer: ReturnType<typeof setTimeout> | null = null

  const save = () => {
    timer = null
    writeSaved(storage, useStadiumStore.getState().spec)
  }
  /** Saves now if a save is waiting. */
  const flush = () => {
    if (timer === null) return
    clearTimeout(timer)
    save()
  }

  const unsubscribe = useStadiumStore.subscribe((state, previous) => {
    if (state.spec === previous.spec) return // e.g. only the history changed
    if (timer !== null) clearTimeout(timer)
    timer = setTimeout(save, delayMs)
  })

  const hasWindow = typeof window !== 'undefined'
  if (hasWindow) window.addEventListener('pagehide', flush)

  return () => {
    flush()
    unsubscribe()
    if (hasWindow) window.removeEventListener('pagehide', flush)
  }
}
