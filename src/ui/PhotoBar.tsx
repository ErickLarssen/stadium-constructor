// The bar of photo mode (phase 22), at the bottom of the scene: time of day, save the photo or leave.
// Esc leaves too. The options of the next steps (crowd, shadows) go here.

import { useEffect } from 'react'
import type { TimeOfDay } from '../core/dayNight'
import { usePhotoStore } from '../store/usePhotoStore'
import { useViewStore } from '../store/useViewStore'

const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: 'day', label: 'Dia' },
  { value: 'sunset', label: 'Pôr do sol' },
  { value: 'night', label: 'Noite' },
]

export default function PhotoBar() {
  const active = usePhotoStore((state) => state.active)
  const exit = usePhotoStore((state) => state.exit)
  const requestCapture = usePhotoStore((state) => state.requestCapture)
  const sunset = usePhotoStore((state) => state.sunset)
  const setSunset = usePhotoStore((state) => state.setSunset)
  const night = useViewStore((state) => state.night)
  const setNight = useViewStore((state) => state.setNight)
  const time: TimeOfDay = sunset ? 'sunset' : night ? 'night' : 'day'

  function chooseTime(value: TimeOfDay) {
    setSunset(value === 'sunset')
    setNight(value === 'night')
  }

  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') exit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, exit])

  if (!active) return null

  return (
    <div className="photo-bar" role="toolbar" aria-label="Modo foto">
      <span className="photo-bar__title">📷 Modo foto</span>
      <span className="photo-bar__hint">Arraste para escolher o ângulo.</span>
      <div className="photo-bar__choices" role="radiogroup" aria-label="Hora do dia">
        {TIMES.map((option) => (
          <button
            key={option.value}
            type="button"
            role="radio"
            aria-checked={time === option.value}
            className={`photo-bar__choice${time === option.value ? ' photo-bar__choice--on' : ''}`}
            onClick={() => chooseTime(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <button type="button" className="button button--primary" onClick={requestCapture}>
        Salvar foto
      </button>
      <button type="button" className="button" onClick={exit}>
        Sair
      </button>
    </div>
  )
}
