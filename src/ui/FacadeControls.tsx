// Facade (phase 17): what the outside wall of the stadium is made of, and its color. It only
// reads and changes the StadiumSpec through the store.

import { facadeColor } from '../core/facadeStyles'
import { ENVELOPE_EXPONENT, ENVELOPE_GAP, type EnvelopeShape } from '../core/spec'
import { exponentFromPercent, percentFromExponent } from '../core/superellipse'
import { formatMeters } from './format'
import SliderControl from './SliderControl'
import type { DecorationChoice, FacadeStyle, SignChoice, TowerStyle } from '../core/spec'
import { hasMainWall, signSides } from '../core/stadiumSign'
import { SIGN_TEXT_MAX } from '../core/spec'
import { sectionName } from './labels'
import NameField from './NameField'
import { towersBlocker } from '../core/structureTowers'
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

const ENVELOPES: { value: EnvelopeShape; label: string; hint: string }[] = [
  { value: 'none', label: 'Junto à arquibancada', hint: 'A fachada segue o formato da arquibancada.' },
  { value: 'circle', label: 'Círculo', hint: 'Uma casca redonda em volta do estádio. É a que mais avança atrás das laterais, porque o campo é comprido.' },
  { value: 'oval', label: 'Oval', hint: 'Uma casca oval, na proporção do estádio.' },
  { value: 'superellipse', label: 'Superelipse', hint: 'Uma casca entre o oval e o retângulo de cantos arredondados.' },
]

const TOWERS: { value: TowerStyle; label: string }[] = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'concrete', label: 'Concreto' },
  { value: 'lattice', label: 'Treliça metálica' },
]

const THEMES: { value: DecorationChoice; label: string; hint: string }[] = [
  { value: 'none', label: 'Nenhum', hint: 'Sem tema decorativo.' },
  { value: 'geometric', label: 'Padrão geométrico', hint: 'Tela vazada de estrelas de oito pontas, na cor secundária, por fora da fachada.' },
  { value: 'tent', label: 'Coroa de tenda', hint: 'Picos de lona na borda de cima, alternando branco e a cor primária.' },
  { value: 'dune', label: 'Ondas de duna', hint: 'Faixa no alto com a borda ondulada, em camadas de tons de areia.' },
]

const SIGNS: { value: SignChoice; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'main', label: 'Só no lado principal' },
  { value: 'all', label: 'Nos quatro lados' },
]

export default function FacadeControls() {
  const facade = useStadiumStore((state) => state.spec.facade)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const ledOn = useStadiumStore((state) => state.spec.lighting?.facade !== undefined)
  const setFacadeStyle = useStadiumStore((state) => state.setFacadeStyle)
  const setFacadeColor = useStadiumStore((state) => state.setFacadeColor)
  const style: FacadeStyle = facade?.style ?? 'none'
  const towers = useStadiumStore((state) => state.spec.towers)
  const decoration = useStadiumStore((state) => state.spec.decoration)
  const sign = useStadiumStore((state) => state.spec.sign)
  const setSign = useStadiumStore((state) => state.setSign)
  const updateSign = useStadiumStore((state) => state.updateSign)
  const stadiumName = useStadiumStore((state) => state.spec.meta.stadiumName)
  const secondary = useStadiumStore((state) => state.spec.meta.colors.secondary)
  const signChoice: SignChoice = sign?.sides ?? 'none'
  const noName = useStadiumStore((state) => state.spec.meta.stadiumName.trim() === '')
  const noMainWall = useStadiumStore((state) => !hasMainWall(state.spec))
  const setDecoration = useStadiumStore((state) => state.setDecoration)
  const theme: DecorationChoice = decoration?.theme ?? 'none'
  const floodlightTowers = useStadiumStore((state) => state.spec.lighting?.floodlights === 'towers')
  const noRoof = useStadiumStore((state) => towersBlocker(state.spec) === 'roof')
  const setTowerStyle = useStadiumStore((state) => state.setTowerStyle)
  const towerStyle: TowerStyle = towers?.style ?? 'none'

  const envelope = useStadiumStore((state) => state.spec.envelope)
  const setEnvelopeShape = useStadiumStore((state) => state.setEnvelopeShape)
  const setEnvelopeGap = useStadiumStore((state) => state.setEnvelopeGap)
  const setEnvelopeExponent = useStadiumStore((state) => state.setEnvelopeExponent)
  const envelopeShape: EnvelopeShape = envelope?.shape ?? 'none'

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Fachada</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Formato da fachada</span>
          <select value={envelopeShape} onChange={(event) => setEnvelopeShape(event.target.value as EnvelopeShape)}>
            {ENVELOPES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">{ENVELOPES.find((option) => option.value === envelopeShape)?.hint}</p>
      {envelope?.shape === 'superellipse' && (
        <SliderControl
          label="Cantos: do oval ao retângulo"
          value={Math.round(percentFromExponent(envelope.exponent ?? ENVELOPE_EXPONENT))}
          range={{ min: 0, max: 100, step: 1 }}
          format={(percent) => (percent === 0 ? 'Oval' : `${percent}%`)}
          hint="0% é o oval; 100% é quase um retângulo de cantos arredondados."
          onChange={(percent) => setEnvelopeExponent(exponentFromPercent(percent))}
        />
      )}
      {envelope && (
        <SliderControl
          label="Espaço para circulação"
          value={envelope.gap}
          range={{ min: ENVELOPE_GAP.min, max: ENVELOPE_GAP.max, step: 0.1 }}
          format={formatMeters}
          hint="Distância livre entre a fachada e o que fica dentro dela (arquibancada, cobertura, escadas, rampas e torres). O tamanho da fachada é automático. Mínimo de 1,8 m: dois cadeirantes se cruzam."
          onChange={setEnvelopeGap}
        />
      )}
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
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Tema decorativo</span>
          <select value={theme} onChange={(event) => setDecoration(event.target.value as DecorationChoice)}>
            {THEMES.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">{THEMES.find((option) => option.value === theme)?.hint}</p>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Letreiro com o nome</span>
          <select value={signChoice} onChange={(event) => setSign(event.target.value as SignChoice)}>
            {SIGNS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {!sign
          ? 'O nome do estádio em letras grandes no alto da fachada, na cor secundária. Acende à noite.'
          : noName && !Object.values(sign.texts ?? {}).some((text) => text?.trim())
            ? 'O letreiro não aparece: o estádio está sem nome (seção Clube) e nenhum lado tem texto próprio.'
            : noMainWall
              ? 'Sem arquibancada na lateral oeste (o lado principal): lá o letreiro não aparece.'
              : 'Usa o nome do estádio (seção Clube), ou o texto de cada lado abaixo. Acende à noite.'}
      </p>
      {sign && (
        <>
          <ColorField label="Cor das letras" value={sign.textColor ?? secondary} onChange={(textColor) => updateSign({ textColor })}>
            {sign.textColor && (
              <button
                type="button"
                className="link-button"
                title="Voltar à cor secundária do clube"
                onClick={(event) => {
                  event.preventDefault()
                  updateSign({ textColor: null })
                }}
              >
                usar padrão
              </button>
            )}
          </ColorField>
          <div className="choice-rows">
            <label className="choice-rows__check">
              <input
                type="checkbox"
                checked={sign.background !== undefined}
                onChange={(event) => updateSign({ background: event.target.checked ? '#15171a' : null })}
              />
              Placa de fundo
            </label>
          </div>
          {sign.background && <ColorField label="Cor da placa" value={sign.background} onChange={(background) => updateSign({ background })} />}
          {signSides(sign.sides).map((side) => (
            <NameField
              key={`${side}:${sign.texts?.[side] ?? ''}`}
              label={`Texto: ${sectionName({ kind: 'side', side }).toLowerCase()} (vazio = nome do estádio${stadiumName.trim() ? `, "${stadiumName.trim()}"` : ''})`}
              value={sign.texts?.[side] ?? ''}
              maxLength={SIGN_TEXT_MAX}
              onCommit={(text) => updateSign({ text: { side, text } })}
            />
          ))}
          <p className="slider-control__hint">Use nomes fictícios: nada de marcas ou patrocinadores reais.</p>
        </>
      )}
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Torres estruturais</span>
          <select value={towerStyle} disabled={noRoof && !towers} onChange={(event) => setTowerStyle(event.target.value as TowerStyle)}>
            {TOWERS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">
        {noRoof
          ? towers
            ? 'As torres não aparecem: elas sustentam a cobertura, e o estádio está sem cobertura.'
            : 'As torres sustentam a cobertura: coloque uma cobertura para usá-las.'
          : 'Uma torre em cada quina, com vigas até a cobertura. Com rampas, a rampa sobe em volta dela.'}
        {towers && !noRoof && floodlightTowers && ' Os refletores de torre ficam no topo delas.'}
      </p>
    </section>
  )
}
