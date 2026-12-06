// Watches the frame rate (phase 16, step 5). Every FPS_WINDOW_SECONDS it measures the frames per
// second; after SLOW_WINDOWS slow measurements in a row (below LOW_FPS, the limit in CLAUDE.md)
// it suggests a lower graphics quality, once per visit. Draws nothing.

import { useFrame } from '@react-three/fiber'
import { useRef } from 'react'
import { FPS_WINDOW_SECONDS, lowerQuality, shouldSuggestLowerQuality } from '../core/quality'
import { useNoticeStore } from '../store/useNoticeStore'
import { useViewStore } from '../store/useViewStore'

const LABELS = { low: 'Baixa', medium: 'Média', high: 'Alta' } as const

export default function FpsWatch() {
  const windows = useRef<number[]>([])
  const frames = useRef(0)
  const started = useRef(-1)
  const warned = useRef(false)

  useFrame(({ clock }) => {
    if (warned.current) return
    const now = clock.elapsedTime
    // The first window starts after the page has settled (loading makes the first seconds slow).
    if (started.current < 0) {
      if (now > FPS_WINDOW_SECONDS) started.current = now
      return
    }
    frames.current++
    const elapsed = now - started.current
    if (elapsed < FPS_WINDOW_SECONDS) return
    windows.current = [...windows.current.slice(-4), frames.current / elapsed]
    frames.current = 0
    started.current = now
    const { quality, setQuality } = useViewStore.getState()
    if (!shouldSuggestLowerQuality(windows.current, quality)) return
    warned.current = true
    const lower = lowerQuality(quality)!
    useNoticeStore.getState().show({
      tone: 'warning',
      message: `A cena está lenta neste computador (${Math.round(windows.current[windows.current.length - 1])} quadros por segundo).`,
      action: { label: `Usar qualidade ${LABELS[lower]}`, run: () => setQuality(lower) },
    })
  })

  return null
}
