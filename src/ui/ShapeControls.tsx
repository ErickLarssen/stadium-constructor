// The "Formato do estádio" section of the editor panel: the shape of the whole
// stadium seen from above (the same for every tier). Only changes the spec through the store.

import { firstRowDistance, minOvalEndSpace, OVAL_MAX_END_SPACE, ovalExponent, ovalKeepOut } from '../core/ovalLayout'
import { resolvePlanLayout } from '../core/sectionPlan'
import { lowerHasOwnSides, type TrackMode, trackMode } from '../core/frontRing'
import { lowerSetbackRange } from '../core/tierLimits'
import { exponentFromPercent, percentFromExponent } from '../core/superellipse'
import type { EndStyle, StadiumEnd, StadiumShape } from '../core/spec'
import type { FreeMirror } from '../core/freePlan'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'
import { formatMeters } from './format'
import ColorField from './ColorField'
import SliderControl from './SliderControl'

const OPTIONS: { value: StadiumShape; label: string }[] = [
  { value: 'rounded', label: 'Arredondado' },
  { value: 'square', label: 'Quadrado' },
  { value: 'rectangular', label: 'Retangular' },
  { value: 'oval', label: 'Oval' },
  { value: 'free', label: 'Livre' },
]

const HINTS: Record<StadiumShape, string> = {
  rounded: 'Cantos em curva, ligando as arquibancadas.',
  square: 'Cantos fechados em ângulo reto, sem curva.',
  rectangular: 'Quatro arquibancadas retas separadas, com os cantos abertos.',
  oval: 'Anel contínuo em elipse, com mais espaço atrás dos gols.',
  free: 'Anel contínuo que segue uma curva livre em volta do campo, desenhada por 12 pontos. Começa como um anel arredondado. Sem pista de atletismo e sem fundo reto.',
}

/** Free plan symmetry (phase 28, step 3): which points move together when one is dragged. */
const MIRRORS: { value: FreeMirror | 'free'; label: string; hint: string }[] = [
  { value: 'both', label: 'Nos dois', hint: 'Arrastar um ponto move também os seus 3 espelhos: o estádio fica simétrico nos quatro quartos.' },
  { value: 'sides', label: 'Laterais iguais', hint: 'A lateral leste espelha a oeste: arrastar um ponto move também o do outro lado do campo.' },
  { value: 'ends', label: 'Fundos iguais', hint: 'O fundo norte espelha o sul: arrastar um ponto move também o de trás do outro gol.' },
  { value: 'free', label: 'Livre', hint: 'Cada ponto se move sozinho: dá para fazer uma forma torta.' },
]

/** Phase 35: what is around the field of the oval. */
const TRACK_MODES: { value: TrackMode; label: string }[] = [
  { value: 'track', label: 'Com pista' },
  { value: 'none', label: 'Sem pista' },
  { value: 'ring', label: 'Tirar a pista e aproximar' },
]

const END_ROWS: { end: StadiumEnd; label: string }[] = [
  { end: 'north', label: 'Fundo norte' },
  { end: 'south', label: 'Fundo sul' },
]

const END_OPTIONS: { value: EndStyle; label: string }[] = [
  { value: 'same', label: 'Igual ao estádio' },
  { value: 'closed', label: 'Reto, cantos fechados' },
  { value: 'open', label: 'Reto, cantos abertos' },
]

export default function ShapeControls() {
  const spec = useStadiumStore((state) => state.spec)
  const setStadiumShape = useStadiumStore((state) => state.setStadiumShape)
  const setOvalEndSpace = useStadiumStore((state) => state.setOvalEndSpace)
  const setOvalExponent = useStadiumStore((state) => state.setOvalExponent)
  const setTrackMode = useStadiumStore((state) => state.setTrackMode)
  const setFrontRingSetback = useStadiumStore((state) => state.setFrontRingSetback)
  const mode = trackMode(spec)
  // Phase 42: the ring's rows go all the way round, so no side of the lower tier may have its own measures.
  const ownSides = lowerHasOwnSides(spec)
  const lowerTier = spec.tiers.find((tier) => tier.level === 0)
  const endFront = lowerTier?.setback ?? 0
  const sideFront = spec.layout.frontRing?.sideSetback ?? endFront
  const ringFits = (spec.layout.ends?.north ?? 'same') === 'same' && (spec.layout.ends?.south ?? 'same') === 'same'
  const setTrackColor = useStadiumStore((state) => state.setTrackColor)
  const track = spec.layout.track
  const setEndStyle = useStadiumStore((state) => state.setEndStyle)
  const ends = spec.layout.ends ?? { north: 'same', south: 'same' }
  const shape = spec.layout.shape
  // Free plan (phase 28, step 2): drag the control points in the 3D view.
  const editingCurve = useViewStore((state) => state.editingCurve)
  const setEditingCurve = useViewStore((state) => state.setEditingCurve)
  const resetFreePoints = useStadiumStore((state) => state.resetFreePoints)
  const setFreeMirror = useStadiumStore((state) => state.setFreeMirror)
  const mirror = spec.layout.free?.mirror ?? 'free'

  // Oval: the slider shows the real distance from the goal line to the first row
  // (first row distance + extra end space); the touchline distance follows automatically.
  const firstRow = firstRowDistance(spec)
  const minEndSpace = minOvalEndSpace(spec.field, firstRow, ovalKeepOut(spec), ovalExponent(spec))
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
      {shape === 'oval' && (
        // Phase 25: the rings go from the ellipse (0%) to almost a rectangle with rounded corners (100%).
        <SliderControl
          label="Cantos: do oval ao retângulo"
          value={Math.round(percentFromExponent(ovalExponent(spec)))}
          range={{ min: 0, max: 100, step: 5 }}
          format={(percent) => (percent === 0 ? 'Oval' : `${percent}%`)}
          hint="0% é a elipse; 100% é quase um retângulo de cantos arredondados. Cantos mais cheios, mais lugares."
          onChange={(percent) => setOvalExponent(exponentFromPercent(percent))}
        />
      )}
      {shape === 'free' && (
        <div className="tier-card__group">
          <div className="choice-rows">
            <button type="button" className={`button${editingCurve ? ' button--primary' : ''}`} onClick={() => setEditingCurve(!editingCurve)}>
              {editingCurve ? 'Concluir' : 'Editar a curva'}
            </button>
            <button type="button" className="button" onClick={resetFreePoints}>
              Voltar ao início
            </button>
          </div>
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Simetria</span>
              <select value={mirror} onChange={(event) => setFreeMirror(event.target.value === 'free' ? null : (event.target.value as FreeMirror))}>
                {MIRRORS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="slider-control__hint">{MIRRORS.find((option) => option.value === mirror)?.hint}</p>
          <p className="slider-control__hint">
            {editingCurve
              ? 'Arraste os pontos amarelos (vista de cima). A arquibancada se ajusta ao soltar; cada arrasto se desfaz com "Desfazer". Esc ou "Concluir" termina.'
              : '"Editar a curva" mostra os 12 pontos da curva para arrastar.'}
          </p>
        </div>
      )}
      {shape !== 'free' && (
      <details className="tier-card__more">
        <summary>Fundos com estilo próprio</summary>
        <p className="slider-control__hint">
          Cada fundo (atrás de um gol) pode fugir do formato: uma arquibancada reta, com os cantos fechados em
          ângulo reto ou abertos. No oval, vira uma ferradura com o fundo reto.
        </p>
        <div className="choice-rows">
          {END_ROWS.map(({ end, label }) => (
            <label key={end} className="choice-rows__row">
              <span>{label}</span>
              <select value={ends[end]} onChange={(event) => setEndStyle(end, event.target.value as EndStyle)}>
                {END_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          ))}
        </div>
      </details>
      )}
      {shape === 'oval' && (
        <div className="tier-card__group">
          <span className="tier-card__label">Em volta do campo</span>
          <div className="segmented segmented--grid" role="group" aria-label="Em volta do campo">
            {TRACK_MODES.map((option) => (
              <button
                key={option.value}
                type="button"
                className="segmented__button"
                aria-pressed={mode === option.value}
                disabled={option.value === 'ring' && mode !== 'ring' && (!ringFits || ownSides)}
                onClick={() => setTrackMode(option.value)}
              >
                {option.label}
              </button>
            ))}
          </div>
          {!ringFits && (
            <p className="slider-control__hint">
              {mode === 'ring' ? 'O anel remodelado fica guardado, mas só aparece' : '"Tirar a pista e aproximar" só funciona'} com os dois
              fundos iguais ao estádio (sem fundo reto).
            </p>
          )}
          {ringFits && ownSides && mode !== 'ring' && (
            <p className="slider-control__hint">
              "Tirar a pista e aproximar" só funciona sem lados com medidas próprias no anel inferior.
            </p>
          )}
          {mode === 'ring' && ringFits && (
            <>
              <p className="slider-control__hint">
                Sem a pista, o anel inferior é remodelado: a frente chega perto do campo, no formato dele, e o fundo
                continua no oval, sem mudar os anéis de cima. O gramado fica{' '}
                {formatMeters(spec.layout.frontRing?.lift ?? 0)} mais baixo. Cada parte da frente chega o mais perto que
                deixa todos verem o campo (valor C de 60 mm): agora a {formatMeters(sideFront)} das laterais e a{' '}
                {formatMeters(endFront)} dos gols.
              </p>
              <SliderControl
                label="Distância mínima da 1ª fileira"
                value={spec.layout.frontRing?.setback ?? 0}
                range={lowerSetbackRange(spec.field.runoff)}
                format={formatMeters}
                hint="O anel nunca chega mais perto do campo que isto. Mais longe, menos lugares e visão ainda melhor."
                onChange={setFrontRingSetback}
              />
            </>
          )}
          {mode === 'track' && (
            <>
              <p className="slider-control__hint">
                Pista oficial de 400 m com 8 raias. A elipse se afasta sozinha para caber a pista.
              </p>
              <ColorField label="Cor da pista" value={track.color} onChange={setTrackColor} />
            </>
          )}
        </div>
      )}
    </section>
  )
}
