// The "Cobertura" section of the editor panel: coverage buttons and color.
// It only changes the spec through the store actions.

import type { Roof } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'

const OPTIONS: { value: Roof['coverage']; label: string }[] = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'partial', label: 'Parcial' },
  { value: 'full', label: 'Total' },
]

const HINTS: Record<Roof['coverage'], string> = {
  none: 'Estádio a céu aberto.',
  partial: 'Cobre a metade de trás das arquibancadas.',
  full: 'Cobre todas as fileiras, até a frente.',
}

export default function RoofControls() {
  const roof = useStadiumStore((state) => state.spec.roof)
  const setRoofCoverage = useStadiumStore((state) => state.setRoofCoverage)
  const setRoofColor = useStadiumStore((state) => state.setRoofColor)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Cobertura</h2>
      <div className="segmented" role="group" aria-label="Tipo de cobertura">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented__button"
            aria-pressed={roof.coverage === option.value}
            onClick={() => setRoofCoverage(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="slider-control__hint">{HINTS[roof.coverage]}</p>
      {roof.coverage !== 'none' && (
        <label className="color-control">
          <span>Cor da cobertura</span>
          <input type="color" value={roof.color} onChange={(event) => setRoofColor(event.target.value)} />
        </label>
      )}
    </section>
  )
}
