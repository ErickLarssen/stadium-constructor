// Facade (phase 17): what the outside wall of the stadium is made of, and its color. It only
// reads and changes the StadiumSpec through the store.

import { facadePalette } from '../core/catalog/buildFacade'
import { facadeProfile } from '../core/catalog/facadeDepth'
import { facadeDesign } from '../core/catalog/facades'
import { STYLE_ENTRIES } from '../core/catalog/stylePreviews'
import type { WallProfile } from '../core/catalog/types'
import { facadeColor } from '../core/facadeStyles'
import type { DecorationChoice, SignChoice, TowerStyle } from '../core/spec'
import { hasMainWall, signSides } from '../core/stadiumSign'
import { SIGN_TEXT_MAX } from '../core/spec'
import { sectionName } from './labels'
import NameField from './NameField'
import { towersBlocker } from '../core/structureTowers'
import { useFacadeGalleryStore } from '../store/useFacadeGalleryStore'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import SliderControl from './SliderControl'

const PROFILES: { value: WallProfile; label: string }[] = [
  { value: 'straight', label: 'Reta' },
  { value: 'flare', label: 'Abre para cima' },
  { value: 'taper', label: 'Abre para baixo' },
  { value: 'belly', label: 'Barriga' },
  { value: 'waist', label: 'Cintura' },
  { value: 'wavy', label: 'Ondulada' },
]

/** Size of the pieces of a catalogue facade: a look, not a norm. */
const SIZE_RANGE = { min: 0.5, max: 2, step: 0.1 }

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
  const updateFacade = useStadiumStore((state) => state.updateFacade)
  const openGallery = useFacadeGalleryStore((state) => state.show)
  const setFacadeColor = useStadiumStore((state) => state.setFacadeColor)
  const design = facadeDesign(facade?.design)
  const current = design ?? STYLE_ENTRIES.find((entry) => entry.style === (facade?.style ?? 'none'))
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

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Fachada</h2>
      <button type="button" className="button facade-controls__current" onClick={openGallery}>
        <span>{current?.name ?? 'Parede pintada'}</span>
        <span>Ver todas</span>
      </button>
      <p className="slider-control__hint">
        {current?.hint}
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
      {design && (
        <>
          <ColorField label="Segunda cor" value={facadePalette(design, facade, colors).accent} onChange={(accent) => updateFacade({ accent })}>
            {facade?.accent && (
              <button
                type="button"
                className="link-button"
                title="Voltar à segunda cor do modelo"
                onClick={(event) => {
                  event.preventDefault()
                  updateFacade({ accent: null })
                }}
              >
                usar padrão
              </button>
            )}
          </ColorField>
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Forma da parede</span>
              <select value={facadeProfile(facade)} onChange={(event) => updateFacade({ profile: event.target.value as WallProfile })}>
                {PROFILES.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <SliderControl
            label="Tamanho das peças"
            value={facade?.size ?? 1}
            range={SIZE_RANGE}
            format={(value) => `${Math.round(value * 100)}%`}
            onChange={(size) => updateFacade({ size: size === 1 ? null : size })}
          />
        </>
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
