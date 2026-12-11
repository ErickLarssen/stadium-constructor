// "Acabamento da arquibancada" (phase 27, step 2): concrete color, parapet color and the railing at
// the front of every stand. It only changes the spec through the store action.

import type { ReactNode } from 'react'
import type { RailingStyle } from '../core/spec'
import { DEFAULT_CONCRETE_COLOR } from '../core/constants'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'

const RAILINGS: { value: RailingStyle | 'none'; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'glass', label: 'Vidro' },
  { value: 'metal', label: 'Metálico' },
  { value: 'concrete', label: 'Concreto' },
]

/** "usar padrão": takes a color choice out (inside a <label>, it must not open the color picker). */
function DefaultButton({ onClick }: { onClick: () => void }): ReactNode {
  return (
    <button
      type="button"
      className="link-button"
      title="Voltar à cor padrão"
      onClick={(event) => {
        event.preventDefault()
        onClick()
      }}
    >
      usar padrão
    </button>
  )
}

export default function StandFinishControls() {
  const finish = useStadiumStore((state) => state.spec.standFinish)
  const secondary = useStadiumStore((state) => state.spec.meta.colors.secondary)
  const update = useStadiumStore((state) => state.updateStandFinish)

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Acabamento da arquibancada</h2>
      <ColorField label="Cor do concreto" value={finish?.concrete ?? DEFAULT_CONCRETE_COLOR} onChange={(concrete) => update({ concrete })}>
        {finish?.concrete && <DefaultButton onClick={() => update({ concrete: null })} />}
      </ColorField>
      <ColorField label="Cor da mureta" value={finish?.parapet ?? secondary} onChange={(parapet) => update({ parapet })}>
        {finish?.parapet && <DefaultButton onClick={() => update({ parapet: null })} />}
      </ColorField>
      <p className="slider-control__hint">A mureta é a parede da frente de cada anel, virada para o campo. Sem cor própria, usa a cor secundária do clube.</p>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Guarda-corpo</span>
          <select
            value={finish?.railing ?? 'none'}
            onChange={(event) => update({ railing: event.target.value === 'none' ? null : (event.target.value as RailingStyle) })}
          >
            {RAILINGS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        Na frente de cada anel, com 80 cm de altura acima da primeira fileira (a altura das normas para guarda-corpo logo à
        frente das cadeiras). Para na saída do túnel.
      </p>
    </section>
  )
}
