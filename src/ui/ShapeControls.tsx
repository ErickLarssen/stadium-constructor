// The "Formato do estádio" section of the editor panel: the shape of the whole
// stadium seen from above (the same for every tier). Only changes the spec through the store.

import { firstRowDistance, minOvalEndSpace, OVAL_MAX_END_SPACE, runoffKeepOut } from '../core/ovalLayout'
import { resolvePlanLayout } from '../core/sectionPlan'
import type { StadiumShape } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatMeters } from './format'
import SliderControl from './SliderControl'

const OPTIONS: { value: StadiumShape; label: string }[] = [
  { value: 'rounded', label: 'Arredondado' },
  { value: 'square', label: 'Quadrado' },
  { value: 'rectangular', label: 'Retangular' },
  { value: 'oval', label: 'Oval' },
]

const HINTS: Record<StadiumShape, string> = {
  rounded: 'Cantos em curva, ligando as arquibancadas.',
  square: 'Cantos fechados em ângulo reto, sem curva.',
  rectangular: 'Quatro arquibancadas retas separadas, com os cantos abertos.',
  oval: 'Anel contínuo em elipse, com mais espaço atrás dos gols.',
}

export default function ShapeControls() {
  const spec = useStadiumStore((state) => state.spec)
  const setStadiumShape = useStadiumStore((state) => state.setStadiumShape)
  const setOvalEndSpace = useStadiumStore((state) => state.setOvalEndSpace)
  const shape = spec.layout.shape

  // Oval: the slider shows the real distance from the goal line to the first row
  // (first row distance + extra end space); the touchline distance follows automatically.
  const firstRow = firstRowDistance(spec)
  const minEndSpace = minOvalEndSpace(spec.field, firstRow, [runoffKeepOut(spec.field)])
  const { oval } = resolvePlanLayout(spec)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Formato do estádio</h2>
      <div className="segmented segmented--grid" role="group" aria-label="Formato do estádio">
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
      {shape === 'oval' && (
        <SliderControl
          label="Espaço atrás dos gols"
          value={oval.x}
          range={{ min: minEndSpace, max: OVAL_MAX_END_SPACE, step: 1 }}
          format={(extra) => formatMeters(firstRow + extra)}
          hint={`Da linha do gol até a 1ª fileira. Nas laterais, a elipse fica a ${formatMeters(firstRow + oval.z)} do campo (automático, para contornar as bandeirinhas).`}
          onChange={setOvalEndSpace}
        />
      )}
    </section>
  )
}
