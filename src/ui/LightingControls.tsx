// Lighting (phase 16): the floodlights of the stadium. They light up at night (the ☾ button in the
// corner of the scene). It only reads and changes the StadiumSpec through the store.

import { floodlightBlocker, floodlightTowersBlocker, lightBarsBlocker } from '../core/floodlights'
import type { FacadePattern, FloodlightKind } from '../core/spec'
import { streetLightsOn } from '../core/streetLights'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'

const FLOODLIGHT_OPTIONS: { value: FloodlightKind; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'towers', label: 'Mastros sobre a arquibancada' },
  { value: 'roof-edge', label: 'Linha na borda da cobertura' },
  { value: 'ring', label: 'Anel de luz sob a cobertura' },
  { value: 'bars', label: 'Barras de luz sobre as laterais' },
]

const FACADE_OPTIONS: { value: FacadePattern; label: string }[] = [
  { value: 'none', label: 'Desligado' },
  { value: 'solid', label: 'Cor sólida' },
  { value: 'gradient', label: 'Degradê' },
  { value: 'stripes', label: 'Listras correndo' },
  { value: 'pulse', label: 'Pulsar' },
  { value: 'waves', label: 'Ondas' },
]

const HINTS: Record<FloodlightKind, string> = {
  none: 'Refletores para os jogos à noite.',
  towers: 'Quatro mastros presos ao alto da arquibancada (ou da cobertura), um em cada canto, com as lâmpadas viradas para o campo.',
  'roof-edge': 'Uma fileira de refletores em cima da borda da cobertura, virados para o campo.',
  ring: 'Uma faixa contínua de luz embaixo da borda da cobertura, em volta do campo.',
  bars: 'Duas barras longas de refletores sobre pilares no alto das arquibancadas oeste e leste, quase de ponta a ponta.',
}

export default function LightingControls() {
  const floodlights: FloodlightKind = useStadiumStore((state) => state.spec.lighting?.floodlights ?? 'none')
  const setFloodlights = useStadiumStore((state) => state.setFloodlights)
  const night = useViewStore((state) => state.night)
  const facade: FacadePattern = useStadiumStore((state) => state.spec.lighting?.facade?.pattern ?? 'none')
  const setFacadePattern = useStadiumStore((state) => state.setFacadePattern)
  const streetLights = useStadiumStore((state) => streetLightsOn(state.spec))
  const setStreetLights = useStadiumStore((state) => state.setStreetLights)
  // The roof styles need a roof somewhere.
  const blocked = useStadiumStore((state) => floodlightBlocker(state.spec) !== null)
  // Towers only with the four corners open, or on an oval with no roof (core/floodlights.ts).
  const towersBlocked = useStadiumStore((state) => floodlightTowersBlocker(state.spec))
  // Light bars only on an oval with no roof.
  const barsBlocked = useStadiumStore((state) => lightBarsBlocker(state.spec))

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Iluminação</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Refletores</span>
          <select value={floodlights} onChange={(event) => setFloodlights(event.target.value as FloodlightKind)}>
            {FLOODLIGHT_OPTIONS.map((option) => (
              <option
                key={option.value}
                value={option.value}
                disabled={
                  option.value !== floodlights &&
                  ((blocked && (option.value === 'roof-edge' || option.value === 'ring')) || (towersBlocked !== null && option.value === 'towers') ||
                    (barsBlocked !== null && option.value === 'bars'))
                }
              >
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {HINTS[floodlights]}
        {blocked &&
          (floodlights === 'roof-edge' || floodlights === 'ring'
            ? ' Sem cobertura não há onde prendê-los: escolha uma cobertura ou as torres.'
            : ' A linha e o anel precisam de cobertura.')}
        {floodlights === 'towers' && towersBlocked !== null && ' Neste estádio os mastros não são mostrados.'}
        {towersBlocked === 'shape' &&
          ' Os mastros sobre a arquibancada só existem com os quatro cantos abertos (formato Retangular, ou os dois fundos "abertos") ou no estádio oval sem cobertura: com os cantos fechados, a luz vem da cobertura.'}
        {towersBlocked === 'roof' &&
          ' No oval, os mastros e as barras de luz sobre as laterais só existem sem cobertura: com cobertura, a luz vem dela.'}
        {floodlights === 'bars' && barsBlocked !== null && ' As barras de luz só existem no estádio oval sem cobertura: neste estádio elas não são mostradas.'}
        {floodlights !== 'none' && !night && ' Use o botão ☾ no canto da cena para ver acesos.'}
      </p>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>LED na fachada</span>
          <select value={facade} onChange={(event) => setFacadePattern(event.target.value as FacadePattern)}>
            {FACADE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {facade === 'none'
          ? 'Parede de fora e fundo da cobertura iluminados nas cores do clube.'
          : 'Nas cores do clube (primária e secundária). Discreto de dia, forte de noite.'}
      </p>
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input type="checkbox" checked={streetLights} onChange={(event) => setStreetLights(event.target.checked)} />
          Postes de luz
        </label>
      </div>
      <p className="slider-control__hint">
        {streetLights
          ? 'Nas ruas e avenidas da cidade, nas praças, nas vias e estacionamentos do entorno e em volta do estádio. De dia ficam apagados; acendem à noite.'
          : 'Sem postes: à noite, ruas e praças ficam escuras.'}
        {streetLights && !night && ' Use o botão ☾ no canto da cena para ver acesos.'}
      </p>
    </section>
  )
}
