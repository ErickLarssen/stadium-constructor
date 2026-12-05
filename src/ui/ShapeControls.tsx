// The "Formato do estádio" section of the editor panel: the shape of the whole
// stadium seen from above (the same for every tier). Only changes the spec through the store.

import type { StadiumShape } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'

const OPTIONS: { value: StadiumShape; label: string }[] = [
  { value: 'rounded', label: 'Arredondado' },
  { value: 'square', label: 'Quadrado' },
  { value: 'rectangular', label: 'Retangular' },
]

const HINTS: Record<StadiumShape, string> = {
  rounded: 'Cantos em curva, ligando as arquibancadas.',
  square: 'Cantos fechados em ângulo reto, sem curva.',
  rectangular: 'Quatro arquibancadas retas separadas, com os cantos abertos.',
  oval: 'Anel contínuo em elipse.',
}

export default function ShapeControls() {
  const shape = useStadiumStore((state) => state.spec.layout.shape)
  const setStadiumShape = useStadiumStore((state) => state.setStadiumShape)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Formato do estádio</h2>
      <div className="segmented" role="group" aria-label="Formato do estádio">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented__button"
            aria-pressed={shape === option.value}
            onClick={() => setStadiumShape(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="slider-control__hint">{HINTS[shape]} Vale para todos os anéis.</p>
    </section>
  )
}
