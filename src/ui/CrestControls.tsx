// The "Escudo" section of the editor panel (phase 19, step 2): a live preview and the choices of
// the club crest. It only changes the spec through the store actions.

import { useMemo, useRef, useState } from 'react'
import { useCrestImageStore } from '../store/useCrestImageStore'
import { type MosaicSide, mosaicTiers } from '../core/crestMosaic'
import { roofCrest } from '../core/roofCrest'
import { tierName } from './labels'
import { cleanInitials, type Crest, crestColors, goalEndCrests, MAX_INITIALS } from '../core/crest'
import { useStadiumStore } from '../store/useStadiumStore'
import { sideCrests } from '../core/sideCrests'
import { hasTrack } from '../core/ovalLayout'
import ColorField from './ColorField'
import CrestPreview from './CrestPreview'
import NameField from './NameField'

const SHAPES: { value: Crest['shape']; label: string }[] = [
  { value: 'shield', label: 'Escudo clássico' },
  { value: 'round', label: 'Redondo' },
  { value: 'triangle', label: 'Triangular' },
  { value: 'diamond', label: 'Losango' },
  { value: 'square', label: 'Retangular' },
]

const PATTERNS: { value: Crest['pattern']; label: string }[] = [
  { value: 'plain', label: 'Liso' },
  { value: 'stripes', label: 'Listras' },
  { value: 'halves', label: 'Metades' },
  { value: 'diagonal', label: 'Faixa diagonal' },
  { value: 'cross', label: 'Cruz' },
]

const SYMBOLS: { value: Crest['symbol']; label: string }[] = [
  { value: 'none', label: 'Nenhum' },
  { value: 'star', label: 'Estrela' },
  { value: 'ball', label: 'Bola' },
  { value: 'crown', label: 'Coroa' },
  { value: 'bolt', label: 'Raio' },
  { value: 'anchor', label: 'Âncora' },
  { value: 'bird', label: 'Ave' },
]

const MOSAIC_SIDES: { value: MosaicSide; label: string }[] = [
  { value: 'east', label: 'Lateral leste (em frente à principal)' },
  { value: 'north', label: 'Atrás do gol (norte)' },
  { value: 'south', label: 'Atrás do gol (sul)' },
]

const COLOR_LABELS = ['Cor do fundo', 'Cor do padrão', 'Cor dos detalhes'] as const

export default function CrestControls() {
  const crest = useStadiumStore((state) => state.spec.crest)
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const createCrest = useStadiumStore((state) => state.createCrest)
  const removeCrest = useStadiumStore((state) => state.removeCrest)
  const updateCrest = useStadiumStore((state) => state.updateCrest)
  const setCrestColor = useStadiumStore((state) => state.setCrestColor)
  const resetCrestColors = useStadiumStore((state) => state.resetCrestColors)
  const field = useStadiumStore((state) => state.spec.field)
  const goalEndsFit = goalEndCrests(field).length > 0
  // Phase 27, step 6: beside the field (none with the track, a narrow strip, or benches everywhere).
  const sideSpec = useStadiumStore((state) => state.spec)
  const sidesFit = sideCrests(sideSpec).length > 0
  const withTrack = hasTrack(sideSpec)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const layout = useStadiumStore((state) => state.spec.layout)
  const roof = useStadiumStore((state) => state.spec.roof)
  const roofFits = useMemo(() => roofCrest({ tiers, field, layout, roof }) !== null, [tiers, field, layout, roof])
  const hasLed = useStadiumStore((state) => state.spec.lighting?.facade !== undefined)
  // The section of the seat text (phase 27, step 3) is not free for the mosaic.
  const seatText = useStadiumStore((state) => state.spec.seatText)
  const mosaicLevels = useMemo(() => {
    const free = (side: MosaicSide) =>
      mosaicTiers({ tiers, layout, field }, side).filter((level) => !(seatText && seatText.side === side && seatText.tier === level))
    return { east: free('east'), north: free('north'), south: free('south') }
  }, [tiers, layout, field, seatText])
  const tierCount = tiers.length
  const imageData = useCrestImageStore((state) => state.data)
  const chooseImageFile = useCrestImageStore((state) => state.chooseFile)
  const removeImage = useCrestImageStore((state) => state.remove)
  const fileInput = useRef<HTMLInputElement>(null)
  const [imageMessage, setImageMessage] = useState<string | null>(null)

  if (!crest) {
    return (
      <section className="panel-section">
        <h2 className="editor-panel__title">Escudo</h2>
        <p className="slider-control__hint">
          Sem escudo próprio, os telões mostram um escudo provisório nas cores do clube. Crie um escudo original: formato, padrão, cores,
          iniciais e símbolo.
        </p>
        <button type="button" className="segmented__button crest-controls__create" onClick={createCrest}>
          Criar escudo
        </button>
      </section>
    )
  }

  const colors = crestColors(crest, clubColors)
  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Escudo</h2>
      <div className="crest-controls__preview">
        <CrestPreview crest={crest} colors={colors} size={120} image={imageData} />
      </div>
      <div className="crest-controls__image">
        <input
          ref={fileInput}
          type="file"
          accept="image/*"
          hidden
          onChange={async (event) => {
            const file = event.target.files?.[0]
            event.target.value = ''
            if (file) setImageMessage(await chooseImageFile(file))
          }}
        />
        <button type="button" className="segmented__button crest-controls__create" onClick={() => fileInput.current?.click()}>
          {imageData ? 'Trocar imagem própria' : 'Usar imagem própria'}
        </button>
        {imageData && (
          <button
            type="button"
            className="link-button"
            onClick={() => {
              removeImage()
              setImageMessage(null)
            }}
          >
            Remover imagem
          </button>
        )}
      </div>
      <p className="slider-control__hint">
        <strong>Use só uma criação sua.</strong> Escudos e marcas de clubes reais não são permitidos.
      </p>
      {imageData && (
        <p className="slider-control__hint">
          A imagem fica só neste navegador: ela não vai no link. Quem abrir o seu link vê o escudo desenhado abaixo, que continua
          guardado e volta quando você remove a imagem.
        </p>
      )}
      {imageMessage && <p className="slider-control__hint">{imageMessage}</p>}
      <h3 className="crest-controls__subtitle">Desenho</h3>
      <div className="segmented crest-controls__shapes" role="group" aria-label="Formato do escudo">
        {SHAPES.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented__button"
            aria-pressed={crest.shape === option.value}
            title={option.label}
            onClick={() => updateCrest({ shape: option.value })}
          >
            <CrestPreview crest={{ ...crest, shape: option.value, initials: '', symbol: 'none' }} colors={colors} size={28} title={option.label} />
          </button>
        ))}
      </div>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Padrão do fundo</span>
          <select value={crest.pattern} onChange={(event) => updateCrest({ pattern: event.target.value as Crest['pattern'] })}>
            {PATTERNS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        <label className="choice-rows__row">
          <span>Símbolo</span>
          <select value={crest.symbol} onChange={(event) => updateCrest({ symbol: event.target.value as Crest['symbol'] })}>
            {SYMBOLS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <NameField
        key={`initials:${crest.initials}`}
        label="Iniciais (até 4 letras ou números)"
        value={crest.initials}
        maxLength={MAX_INITIALS}
        clean={cleanInitials}
        onCommit={(initials) => updateCrest({ initials })}
      />
      {COLOR_LABELS.map((label, index) => (
        <ColorField key={label} label={label} value={colors[index]} onChange={(color) => setCrestColor(index as 0 | 1 | 2, color)}>
          {index === 0 && crest.colors && (
            <button
              type="button"
              className="link-button"
              title="Voltar às cores do clube"
              onClick={(event) => {
                // Inside a <label>: do not open the color picker.
                event.preventDefault()
                resetCrestColors()
              }}
            >
              usar cores do clube
            </button>
          )}
        </ColorField>
      ))}
      <h3 className="crest-controls__subtitle">Onde o escudo aparece</h3>
      <p className="slider-control__hint">
        Sempre nas bandeirinhas de escanteio e, quando estão ligados, no letreiro da fachada e nos telões (conteúdo "Escudo" ou
        "Alternando"). Escolha também (o mosaico forma o escudo com as cores das cadeiras):
      </p>
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={crest.goalEnds === true}
            disabled={!goalEndsFit && crest.goalEnds !== true}
            onChange={(event) => updateCrest({ goalEnds: event.target.checked })}
          />
          Pintar na grama atrás dos gols
        </label>
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={crest.sides === true}
            disabled={!sidesFit && crest.sides !== true}
            onChange={(event) => updateCrest({ sides: event.target.checked })}
          />
          Pintar na grama ao lado do campo
        </label>
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={crest.roof === true}
            disabled={!roofFits && crest.roof !== true}
            onChange={(event) => updateCrest({ roof: event.target.checked })}
          />
          Pintar no topo da cobertura (lado principal)
        </label>
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={crest.led === true}
            disabled={!hasLed && crest.led !== true}
            onChange={(event) => updateCrest({ led: event.target.checked })}
          />
          Mostrar na fachada de LED
        </label>
      </div>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Mosaico</span>
          <select
            value={crest.seats?.side ?? 'none'}
            onChange={(event) => {
              const side = event.target.value as 'none' | MosaicSide
              if (side === 'none') return updateCrest({ seats: undefined })
              const levels = mosaicLevels[side]
              const keep = crest.seats && levels.includes(crest.seats.tier) ? crest.seats.tier : levels[0]
              if (keep !== undefined) updateCrest({ seats: { side, tier: keep } })
            }}
          >
            <option value="none">Nenhum</option>
            {MOSAIC_SIDES.map((option) => (
              <option key={option.value} value={option.value} disabled={mosaicLevels[option.value].length === 0}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {crest.seats && (
          <label className="choice-rows__row">
            <span>Anel</span>
            <select
              value={crest.seats.tier}
              onChange={(event) => updateCrest({ seats: { side: crest.seats!.side, tier: Number(event.target.value) as 0 | 1 | 2 } })}
            >
              {mosaicLevels[crest.seats.side].map((level) => (
                <option key={level} value={level}>
                  {tierName(level, tierCount)}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {crest.seats && !mosaicLevels[crest.seats.side].includes(crest.seats.tier) && (
        <p className="slider-control__hint">Esse anel não existe mais nesse lado (ou ficou raso demais): o mosaico não aparece. Escolha outro anel.</p>
      )}
      {!sidesFit && (
        <p className="slider-control__hint">
          {withTrack
            ? 'Com pista de atletismo não há grama ao lado do campo para pintar o escudo.'
            : 'Não há grama livre ao lado do campo para pintar o escudo: aumente a área em volta do campo (ou afaste os bancos de reservas).'}
        </p>
      )}
      {!goalEndsFit && (
        <p className="slider-control__hint">Não há grama livre atrás dos gols para pintar o escudo: aumente a área em volta do campo.</p>
      )}
      {!roofFits && <p className="slider-control__hint">Para pintar o escudo na cobertura, ponha cobertura no lado principal (oeste).</p>}
      {crest.roof && roofFits && <p className="slider-control__hint">O escudo da cobertura aparece nas vistas de cima.</p>}
      {!hasLed && <p className="slider-control__hint">Para mostrar o escudo na fachada, ligue o LED na fachada (seção Iluminação).</p>}
      <button type="button" className="link-button" onClick={removeCrest}>
        Remover escudo
      </button>
    </section>
  )
}
