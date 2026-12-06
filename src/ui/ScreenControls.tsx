// Video screens and scoreboard (phase 15): where they go, size and what they show.
// It only reads and changes the StadiumSpec through the store.

import { useMemo } from 'react'
import { screenLayout, type ScreenContent, type ScreenPosition, type ScreenSize } from '../core/screens'
import { useStadiumStore } from '../store/useStadiumStore'

const POSITIONS: { value: ScreenPosition; label: string }[] = [
  { value: 'ends', label: 'Atrás dos gols' },
  { value: 'corners', label: 'Nos cantos' },
]

const SIZES: { value: ScreenSize; label: string }[] = [
  { value: 'small', label: 'Pequeno (12 × 7 m)' },
  { value: 'medium', label: 'Médio (20 × 11 m)' },
  { value: 'large', label: 'Grande (30 × 17 m)' },
]

const CONTENTS: { value: ScreenContent; label: string }[] = [
  { value: 'rotate', label: 'Alternando' },
  { value: 'score', label: 'Placar' },
  { value: 'name', label: 'Nome do estádio' },
  { value: 'crest', label: 'Escudo' },
]

export default function ScreenControls() {
  const spec = useStadiumStore((state) => state.spec)
  const setScreenPosition = useStadiumStore((state) => state.setScreenPosition)
  const setScreenSize = useStadiumStore((state) => state.setScreenSize)
  const setScreenContent = useStadiumStore((state) => state.setScreenContent)
  const screens = spec.screens
  // Places under a roof too low for a screen.
  const missing = useMemo(() => screenLayout(spec).missing, [spec])

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Telões e placar</h2>
      <div className="choice-rows">
        {POSITIONS.map((position) => (
          <label key={position.value} className="choice-rows__check">
            <input
              type="checkbox"
              checked={screens?.positions.includes(position.value) ?? false}
              onChange={(event) => setScreenPosition(position.value, event.target.checked)}
            />
            {position.label}
          </label>
        ))}
        {screens && (
          <>
            <label className="choice-rows__row">
              <span>Tamanho</span>
              <select value={screens.size} onChange={(event) => setScreenSize(event.target.value as ScreenSize)}>
                {SIZES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="choice-rows__row">
              <span>Conteúdo</span>
              <select value={screens.content} onChange={(event) => setScreenContent(event.target.value as ScreenContent)}>
                {CONTENTS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </div>
      <p className="slider-control__hint">
        {!screens
          ? 'Telões que mostram o placar, o nome do estádio e o escudo do clube.'
          : missing > 0
            ? `${missing === 1 ? 'Um lugar fica' : `${missing} lugares ficam`} sem telão: ali a cobertura é baixa demais.`
            : 'Sem cobertura, o telão fica sobre a arquibancada; com cobertura, pendurado embaixo dela. O escudo é provisório até o editor de escudo.'}
      </p>
    </section>
  )
}
