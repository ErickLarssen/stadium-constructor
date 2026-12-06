// Lighting (phase 16): the floodlights of the stadium. They light up at night (the ☾ button in the
// corner of the scene). It only reads and changes the StadiumSpec through the store.

import type { FloodlightKind } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'

const FLOODLIGHT_OPTIONS: { value: FloodlightKind; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'towers', label: 'Torres nos cantos' },
]

export default function LightingControls() {
  const floodlights: FloodlightKind = useStadiumStore((state) => state.spec.lighting?.floodlights ?? 'none')
  const setFloodlights = useStadiumStore((state) => state.setFloodlights)
  const night = useViewStore((state) => state.night)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Iluminação</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Refletores</span>
          <select value={floodlights} onChange={(event) => setFloodlights(event.target.value as FloodlightKind)}>
            {FLOODLIGHT_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {floodlights === 'towers'
          ? 'Quatro torres altas por fora das quinas, depois das saídas, com as lâmpadas viradas para o campo.'
          : 'Refletores para os jogos à noite.'}
        {floodlights !== 'none' && !night && ' Use o botão ☾ no canto da cena para ver acesos.'}
      </p>
    </section>
  )
}
