// The bar of photo mode (phase 22), at the bottom of the scene: time of day, save the photo or leave.
// Esc leaves too. Options: time of day, crowd and the sun's shadows.

import { useEffect } from 'react'
import type { CrowdLevel } from '../core/crowd'
import type { TimeOfDay } from '../core/dayNight'
import { usePhotoStore } from '../store/usePhotoStore'
import { useViewStore } from '../store/useViewStore'
import { startGeminiPhoto } from './geminiClick'

const TIMES: { value: TimeOfDay; label: string }[] = [
  { value: 'day', label: 'Dia' },
  { value: 'sunset', label: 'Pôr do sol' },
  { value: 'night', label: 'Noite' },
]

const CROWDS: { value: CrowdLevel; label: string }[] = [
  { value: 'empty', label: 'Vazio' },
  { value: 'half', label: 'Meia casa' },
  { value: 'full', label: 'Lotado' },
]

/** A row of buttons where one is chosen. */
function Choices<T extends string>({ label, options, value, onChoose }: { label: string; options: { value: T; label: string }[]; value: T; onChoose: (value: T) => void }) {
  return (
    <div className="photo-bar__choices" role="radiogroup" aria-label={label}>
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          className={`photo-bar__choice${value === option.value ? ' photo-bar__choice--on' : ''}`}
          onClick={() => onChoose(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

export default function PhotoBar() {
  const active = usePhotoStore((state) => state.active)
  const exit = usePhotoStore((state) => state.exit)
  const requestCapture = usePhotoStore((state) => state.requestCapture)
  const sunset = usePhotoStore((state) => state.sunset)
  const setSunset = usePhotoStore((state) => state.setSunset)
  const night = useViewStore((state) => state.night)
  const setNight = useViewStore((state) => state.setNight)
  const time: TimeOfDay = sunset ? 'sunset' : night ? 'night' : 'day'
  const crowd = usePhotoStore((state) => state.crowd)
  const setCrowd = usePhotoStore((state) => state.setCrowd)
  const shadows = usePhotoStore((state) => state.shadows)
  const setShadows = usePhotoStore((state) => state.setShadows)
  const finish = usePhotoStore((state) => state.finish)
  const setFinish = usePhotoStore((state) => state.setFinish)

  function chooseTime(value: TimeOfDay) {
    setSunset(value === 'sunset')
    setNight(value === 'night')
  }

  useEffect(() => {
    if (!active) return
    function onKeyDown(event: KeyboardEvent) {
      // With the Gemini window open, Esc closes only the window (GeminiDialog).
      if (event.key === 'Escape' && !usePhotoStore.getState().gemini) exit()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [active, exit])

  if (!active) return null

  return (
    <div className="photo-bar" role="toolbar" aria-label="Modo foto">
      <span className="photo-bar__title">📷 Modo foto</span>
      <span className="photo-bar__hint">Arraste para escolher o ângulo.</span>
      <Choices label="Hora do dia" options={TIMES} value={time} onChoose={chooseTime} />
      <Choices label="Torcida" options={CROWDS} value={crowd} onChoose={setCrowd} />
      <label className="photo-bar__toggle" title={time === 'night' ? 'À noite não há sombra do sol.' : 'Sombras do sol (podem deixar a cena mais lenta).'}>
        <input type="checkbox" checked={shadows} disabled={time === 'night'} onChange={(event) => setShadows(event.target.checked)} />
        Sombras
      </label>
      <label className="photo-bar__toggle" title="Materiais realistas, sombra suave nos cantos e brilho das luzes (pode deixar a cena mais lenta).">
        <input type="checkbox" checked={finish} onChange={(event) => setFinish(event.target.checked)} />
        Acabamento realista
      </label>
      <button type="button" className="button button--primary" onClick={requestCapture}>
        Salvar foto
      </button>
      <button
        type="button"
        className="button"
        title="Baixa a foto, copia um texto pronto e abre o Gemini numa aba nova: lá, anexe a foto e cole o texto."
        onClick={startGeminiPhoto}
      >
        Foto realista no Gemini
      </button>
      <button type="button" className="button" onClick={exit}>
        Sair
      </button>
    </div>
  )
}
