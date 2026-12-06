// Facade (phase 17): what the outside wall of the stadium is made of, and its color. It only
// reads and changes the StadiumSpec through the store.

import { facadeColor } from '../core/facadeStyles'
import type { FacadeStyle } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'

const STYLES: { value: FacadeStyle; label: string; hint: string }[] = [
  { value: 'none', label: 'Parede pintada', hint: 'A parede de fora na cor primária do clube.' },
  { value: 'concrete', label: 'Concreto aparente', hint: 'Placas de concreto com juntas e marcas das formas.' },
  { value: 'metal', label: 'Painéis metálicos', hint: 'Chapas metálicas nervuradas, de cima a baixo.' },
  { value: 'cushions', label: 'Almofadas de membrana', hint: 'Almofadas infladas, translúcidas, em fileiras desencontradas.' },
  { value: 'truss', label: 'Treliça', hint: 'Estrutura de barras em X na frente de uma parede escura.' },
  { value: 'glass', label: 'Vidro', hint: 'Pele de vidro com montantes e travessas metálicas.' },
]

export default function FacadeControls() {
  const facade = useStadiumStore((state) => state.spec.facade)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const ledOn = useStadiumStore((state) => state.spec.lighting?.facade !== undefined)
  const setFacadeStyle = useStadiumStore((state) => state.setFacadeStyle)
  const setFacadeColor = useStadiumStore((state) => state.setFacadeColor)
  const style: FacadeStyle = facade?.style ?? 'none'

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Fachada</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Estilo</span>
          <select value={style} onChange={(event) => setFacadeStyle(event.target.value as FacadeStyle)}>
            {STYLES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {STYLES.find((option) => option.value === style)?.hint}
        {ledOn && ' Com o LED na fachada ligado (seção Iluminação), o LED fica por fora e cobre o estilo.'}
      </p>
      {facade && (
        <ColorField label="Cor da fachada" value={facadeColor(facade, colors)} onChange={setFacadeColor}>
          {facade.color && (
            <button
              type="button"
              className="link-button"
              title="Voltar à cor padrão do estilo"
              onClick={(event) => {
                // Inside a <label>: do not open the color picker.
                event.preventDefault()
                setFacadeColor(null)
              }}
            >
              usar padrão
            </button>
          )}
        </ColorField>
      )}
    </section>
  )
}
