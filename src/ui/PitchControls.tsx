// "Dentro do campo" (phase 13): goals, and later the grass, the tunnel and the ad boards.
// It only changes the spec through the store actions.

import { DEFAULT_GOALS, type GoalNetStyle, type GrassPattern } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'

const NET_STYLES: { value: GoalNetStyle; label: string; hint: string }[] = [
  { value: 'box', label: 'Retangular', hint: 'Rede em caixa: teto reto atrás do travessão e fundo inclinado até o chão.' },
  { value: 'veil', label: 'Véu de noiva', hint: 'A rede sobe até uma barra alta atrás do gol e cai em curva até o chão.' },
]

const PATTERNS: { value: GrassPattern; label: string }[] = [
  { value: 'plain', label: 'Liso' },
  { value: 'stripes', label: 'Listras' },
  { value: 'checker', label: 'Xadrez' },
  { value: 'circles', label: 'Círculos' },
]

export default function PitchControls() {
  const goals = useStadiumStore((state) => state.spec.goals ?? DEFAULT_GOALS)
  const setGoalNetStyle = useStadiumStore((state) => state.setGoalNetStyle)
  const setGoalNetColor = useStadiumStore((state) => state.setGoalNetColor)
  const pattern = useStadiumStore((state) => state.spec.pitch?.pattern ?? 'plain')
  const setGrassPattern = useStadiumStore((state) => state.setGrassPattern)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Dentro do campo</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Gramado</span>
          <select value={pattern} onChange={(event) => setGrassPattern(event.target.value as GrassPattern)}>
            {PATTERNS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">O desenho que o cortador de grama deixa no gramado.</p>
      <div className="segmented" role="group" aria-label="Rede do gol">
        {NET_STYLES.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented__button"
            aria-pressed={goals.netStyle === option.value}
            onClick={() => setGoalNetStyle(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="slider-control__hint">{NET_STYLES.find((option) => option.value === goals.netStyle)?.hint}</p>
      <ColorField label="Cor da rede" value={goals.netColor} onChange={setGoalNetColor} />
    </section>
  )
}
