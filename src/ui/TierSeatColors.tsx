// Seat colors of a whole tier, inside "Mais opções": the tier color and the pattern
// (faixas por fileira, blocos alternados, mosaico). A section with its own color
// (below, "Cor das cadeiras por setor") is not painted by the pattern.
// It only changes the spec through the store actions.

import type { SeatPattern, Tier } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import { formatInteger } from './format'
import SliderControl from './SliderControl'

const PATTERN_OPTIONS: { value: SeatPattern['kind'] | 'plain'; label: string }[] = [
  { value: 'plain', label: 'Liso (uma cor)' },
  { value: 'rows', label: 'Faixas por fileira' },
  { value: 'blocks', label: 'Blocos alternados' },
  { value: 'mosaic', label: 'Mosaico' },
  { value: 'columns', label: 'Listras verticais' },
  { value: 'diagonal', label: 'Listras diagonais' },
]

const HINTS: Record<SeatPattern['kind'], string> = {
  rows: 'Faixas horizontais: um grupo de fileiras em cada cor.',
  blocks: 'Cada bloco de cadeiras entre dois corredores em uma cor.',
  mosaic: 'Cores misturadas cadeira por cadeira, como em muitos estádios.',
  columns: 'Listras de cima a baixo: um grupo de cadeiras em cada cor. Nas curvas, as listras abrem em leque com os corredores.',
  diagonal: 'Listras inclinadas: cada fileira anda uma cadeira para o lado.',
}

const BAND_RANGE = { min: 1, max: 10, step: 1 }

export default function TierSeatColors({ tier }: { tier: Tier }) {
  const clubColors = useStadiumStore((state) => state.spec.meta.colors)
  const setTierSeatColor = useStadiumStore((state) => state.setTierSeatColor)
  const setTierSeatPattern = useStadiumStore((state) => state.setTierSeatPattern)
  const pattern = tier.seatPattern

  const choosePattern = (kind: SeatPattern['kind'] | 'plain') => {
    if (kind === 'plain') return setTierSeatPattern(tier.id, null)
    // A new pattern starts with the tier (or club) seat color and the club secondary color.
    const colors = pattern?.colors ?? [tier.seatColor ?? clubColors.seat, clubColors.secondary]
    setTierSeatPattern(tier.id, { kind, colors, band: pattern?.band ?? 2 })
  }

  const setPatternColor = (index: number, color: string) => {
    if (!pattern) return
    setTierSeatPattern(tier.id, { ...pattern, colors: pattern.colors.map((c, i) => (i === index ? color : c)) })
  }

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Cores das cadeiras do anel</span>
      <label className="choice-rows__row">
        <span>Padrão</span>
        <select value={pattern?.kind ?? 'plain'} onChange={(event) => choosePattern(event.target.value as SeatPattern['kind'] | 'plain')}>
          {PATTERN_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>

      {!pattern && (
        <ColorField label="Cor do anel" value={tier.seatColor ?? clubColors.seat} onChange={(color) => setTierSeatColor(tier.id, color)}>
          {tier.seatColor && (
            <button
              type="button"
              className="link-button"
              title="Voltar à cor das cadeiras do clube"
              onClick={(event) => {
                // Inside a <label>: do not open the color picker.
                event.preventDefault()
                setTierSeatColor(tier.id, null)
              }}
            >
              usar padrão
            </button>
          )}
        </ColorField>
      )}

      {pattern && (
        <>
          <p className="slider-control__hint">{HINTS[pattern.kind]}</p>
          {pattern.colors.map((color, index) => (
            <ColorField key={index} label={`Cor ${index + 1}`} value={color} onChange={(c) => setPatternColor(index, c)}>
              {index === 2 && (
                <button
                  type="button"
                  className="link-button"
                  title="Usar só duas cores"
                  onClick={(event) => {
                    event.preventDefault()
                    setTierSeatPattern(tier.id, { ...pattern, colors: pattern.colors.slice(0, 2) })
                  }}
                >
                  remover
                </button>
              )}
            </ColorField>
          ))}
          {pattern.colors.length < 3 && (
            <button
              type="button"
              className="link-button"
              onClick={() => setTierSeatPattern(tier.id, { ...pattern, colors: [...pattern.colors, clubColors.primary] })}
            >
              + terceira cor
            </button>
          )}
          {(pattern.kind === 'columns' || pattern.kind === 'diagonal') && (
            <SliderControl
              label="Cadeiras por listra"
              value={pattern.band}
              range={BAND_RANGE}
              format={formatInteger}
              onChange={(band) => setTierSeatPattern(tier.id, { ...pattern, band })}
            />
          )}
          {pattern.kind === 'rows' && (
            <SliderControl
              label="Fileiras por faixa"
              value={pattern.band}
              range={BAND_RANGE}
              format={formatInteger}
              onChange={(band) => setTierSeatPattern(tier.id, { ...pattern, band })}
            />
          )}
        </>
      )}
    </div>
  )
}
