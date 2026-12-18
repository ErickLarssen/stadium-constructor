// Surroundings (phase 20): the environment around the stadium (ground and sky).
// It only reads and changes the StadiumSpec through the store.

import type { SurroundingElement } from '../core/surroundingElements'
import type { EnvironmentChoice } from '../core/surroundings'
import { useStadiumStore } from '../store/useStadiumStore'
import type { StadiumSpec } from '../core/spec'
import { isSunken } from '../core/sunkenSite'

const OPTIONS: { value: EnvironmentChoice; label: string }[] = [
  { value: 'none', label: 'Nenhum (chão liso)' },
  { value: 'city', label: 'Cidade' },
  { value: 'park', label: 'Parque' },
  { value: 'countryside', label: 'Campo aberto' },
  { value: 'desert', label: 'Deserto' },
  { value: 'mountains', label: 'Montanhas' },
  { value: 'coast', label: 'Litoral' },
]

const ELEMENTS: { value: SurroundingElement; label: string }[] = [
  { value: 'plaza', label: 'Praça de acesso' },
  { value: 'parking', label: 'Estacionamento' },
  { value: 'streets', label: 'Ruas' },
  { value: 'trees', label: 'Árvores' },
]

const HINTS: Record<EnvironmentChoice, string> = {
  none: 'Um chão liso e neutro em volta do estádio.',
  city: 'Quarteirões em volta do estádio, com ruas, prédios (mais baixos perto, mais altos longe), praças e árvores, chão calçado e um céu um pouco enevoado, de cidade grande.',
  park: 'Gramado verde em volta e céu limpo.',
  countryside: 'Grama mais seca e amarelada, com o céu bem aberto.',
  desert: 'Areia com ondulações do vento e um céu claro e empoeirado.',
  mountains: 'Terra batida com pedrinhas e o céu azul forte das alturas.',
  coast: 'Areia clara de praia e céu azul de beira-mar.',
}

/** Why the entrances can not be turned on, or null. */
function entrancesReason(spec: StadiumSpec): string | null {
  if (isSunken(spec.site)) return 'Entradas na fachada: no estádio rebaixado, as catracas ficam lá em cima, na rua, longe da parede.'
  if (!spec.operation?.turnstiles) return 'Entradas na fachada: ligue as catracas primeiro (cada entrada fica na frente de um bloco delas).'
  return null
}

export default function SurroundingsControls() {
  const environment: EnvironmentChoice = useStadiumStore((state) => state.spec.surroundings?.environment ?? 'none')
  const setEnvironment = useStadiumStore((state) => state.setEnvironment)
  // The list itself (a new empty array here would change on every read).
  const chosen = useStadiumStore((state) => state.spec.surroundings?.elements)
  const elements = chosen ?? []
  const setSurroundingElement = useStadiumStore((state) => state.setSurroundingElement)
  const operation = useStadiumStore((state) => state.spec.operation)
  const setOperation = useStadiumStore((state) => state.setOperation)
  // Phase 36: the entrances need the turnstiles and a stadium at street level (a string: compared by value).
  const entrancesBlocked = useStadiumStore((state) => entrancesReason(state.spec))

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
      {environment !== 'none' && (
        <>
          <div className="choice-rows">
            {ELEMENTS.map((element) => (
              <label key={element.value} className="choice-rows__check">
                <input
                  type="checkbox"
                  checked={elements.includes(element.value)}
                  onChange={(event) => setSurroundingElement(element.value, event.target.checked)}
                />
                {element.label}
              </label>
            ))}
          </div>
          <p className="slider-control__hint">
            Ao trocar de ambiente, os elementos que combinam com ele vêm ligados. Tudo fica fora do estádio, das saídas e das torres.
          </p>
        </>
      )}
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input type="checkbox" checked={operation?.fence ?? false} onChange={(event) => setOperation('fence', event.target.checked)} />
          Grade do perímetro
        </label>
        <label className="choice-rows__check">
          <input type="checkbox" checked={operation?.turnstiles ?? false} onChange={(event) => setOperation('turnstiles', event.target.checked)} />
          Catracas
        </label>
        <label className="choice-rows__check">
          <input type="checkbox" checked={operation?.teamBuses ?? false} onChange={(event) => setOperation('teamBuses', event.target.checked)} />
          Ônibus dos times e zona mista
        </label>
        <label className="choice-rows__check">
          <input type="checkbox" checked={operation?.tvAndVip ?? false} onChange={(event) => setOperation('tvAndVip', event.target.checked)} />
          Área de TV e vagas VIP
        </label>
        <label className="choice-rows__check">
          <input type="checkbox" checked={operation?.transport ?? false} onChange={(event) => setOperation('transport', event.target.checked)} />
          Transporte (ônibus e metrô)
        </label>
        <label className="choice-rows__check">
          <input type="checkbox" checked={operation?.entrances ?? false} disabled={!!entrancesBlocked} onChange={(event) => setOperation('entrances', event.target.checked)} />
          Entradas na fachada
        </label>
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={operation?.furniture ?? false}
            disabled={!!entrancesBlocked || !operation?.entrances}
            onChange={(event) => setOperation('furniture', event.target.checked)}
          />
          Mobiliário da área externa
        </label>
      </div>
      {entrancesBlocked ? (
        <p className="slider-control__hint">{entrancesBlocked}</p>
      ) : (
        <p className="slider-control__hint">
          Entradas: um portal com marquise e uma letra (Portão A, B, C...) na fachada, na frente de cada bloco de catracas, e um piso claro dele até o
          portão da grade. Nos cantos abertos não há parede, então não há portal. Mobiliário: postes (acesos à noite), bancos e lixeiras ao longo
          desses caminhos{operation?.entrances ? '' : '; liga junto com as entradas'}.
        </p>
      )}
      <p className="slider-control__hint">
        A grade (2,5 m, FIFA) fecha o perímetro externo, na borda do lote ou da praça. As catracas ficam em 8 blocos em volta do estádio, quantas a
        capacidade pede para todos entrarem em 1 hora (660 pessoas por hora em cada uma). Os ônibus dos times param do lado da arquibancada principal, onde ficam os vestiários, com a zona mista da imprensa entre eles e o estádio. O pátio de TV e as vagas VIP seguem a categoria UEFA do estádio. O ponto de ônibus fica na calçada de uma rua do lote (ou ao lado da rua do entorno), e a entrada do metrô fica do lado de fora da grade.
      </p>
    </section>
  )
}
