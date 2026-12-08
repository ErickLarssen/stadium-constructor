// Surroundings (phase 20): the environment around the stadium (ground and sky).
// It only reads and changes the StadiumSpec through the store.

import type { EnvironmentChoice } from '../core/surroundings'
import { useStadiumStore } from '../store/useStadiumStore'

const OPTIONS: { value: EnvironmentChoice; label: string }[] = [
  { value: 'none', label: 'Nenhum (chão liso)' },
  { value: 'city', label: 'Cidade' },
  { value: 'park', label: 'Parque' },
  { value: 'countryside', label: 'Campo aberto' },
  { value: 'desert', label: 'Deserto' },
  { value: 'mountains', label: 'Montanhas' },
  { value: 'coast', label: 'Litoral' },
]

const HINTS: Record<EnvironmentChoice, string> = {
  none: 'Um chão liso e neutro em volta do estádio.',
  city: 'Chão calçado em placas e um céu um pouco enevoado, de cidade grande.',
  park: 'Gramado verde em volta e céu limpo.',
  countryside: 'Grama mais seca e amarelada, com o céu bem aberto.',
  desert: 'Areia com ondulações do vento e um céu claro e empoeirado.',
  mountains: 'Terra batida com pedrinhas e o céu azul forte das alturas.',
  coast: 'Areia clara de praia e céu azul de beira-mar.',
}

export default function SurroundingsControls() {
  const environment: EnvironmentChoice = useStadiumStore((state) => state.spec.surroundings?.environment ?? 'none')
  const setEnvironment = useStadiumStore((state) => state.setEnvironment)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Entorno</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Ambiente</span>
          <select value={environment} onChange={(event) => setEnvironment(event.target.value as EnvironmentChoice)}>
            {OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">{HINTS[environment]}</p>
    </section>
  )
}
