// Graphics quality (phase 16, step 5): a preference of this browser, not part of the stadium
// (useViewStore, core/quality.ts).

import type { Quality } from '../core/quality'
import { useViewStore } from '../store/useViewStore'

const OPTIONS: { value: Quality; label: string }[] = [
  { value: 'low', label: 'Baixa' },
  { value: 'medium', label: 'Média' },
  { value: 'high', label: 'Alta' },
]

const HINTS: Record<Quality, string> = {
  low: 'Para computadores mais fracos: menos pixels, cadeiras simplificadas, sem brilho nas lâmpadas.',
  medium: 'Um pouco menos de pixels e uma luz só para os refletores.',
  high: 'Tudo ligado: um cone de luz por refletor.',
}

export default function QualityControls() {
  const quality = useViewStore((state) => state.quality)
  const setQuality = useViewStore((state) => state.setQuality)
  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Qualidade gráfica</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Qualidade</span>
          <select value={quality} onChange={(event) => setQuality(event.target.value as Quality)}>
            {OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">{HINTS[quality]} Fica salva neste navegador e não muda o estádio nem o link.</p>
    </section>
  )
}
