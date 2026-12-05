// "Camarotes" of an upper tier: a band of glazed boxes in the gap above the tier below.
// It only changes the spec through the store actions.

import type { Tier, TierBoxes } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatInteger } from './format'

const STYLE_OPTIONS: { value: TierBoxes['style'] | 'none'; label: string }[] = [
  { value: 'none', label: 'Sem camarotes' },
  { value: 'glass', label: 'Vidro contínuo' },
  { value: 'balcony', label: 'Com sacada' },
  { value: 'recessed', label: 'Recuado' },
]

const PLACEMENT_OPTIONS: { value: TierBoxes['placement']; label: string }[] = [
  { value: 'sides', label: 'Só nas laterais' },
  { value: 'all', label: 'Em todos os setores' },
]

interface BoxControlsProps {
  tier: Tier
  /** How many boxes this tier has (0 when they do not fit or have no tier below them). */
  count: number
}

export default function BoxControls({ tier, count }: BoxControlsProps) {
  const setTierBoxes = useStadiumStore((state) => state.setTierBoxes)
  const boxes = tier.boxes

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Camarotes</span>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Estilo</span>
          <select
            value={boxes?.style ?? 'none'}
            onChange={(event) => {
              const style = event.target.value as TierBoxes['style'] | 'none'
              setTierBoxes(tier.id, style === 'none' ? null : { style, placement: boxes?.placement ?? 'sides' })
            }}
          >
            {STYLE_OPTIONS.map((option) => (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
        {boxes && (
          <label className="choice-rows__row">
            <span>Onde</span>
            <select
              value={boxes.placement}
              onChange={(event) => setTierBoxes(tier.id, { ...boxes, placement: event.target.value as TierBoxes['placement'] })}
            >
              {PLACEMENT_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
      {boxes && (
        <p className="slider-control__hint">
          {count > 0
            ? `${formatInteger(count)} camarotes de 4 m, entre este anel e o de baixo. `
            : 'Nenhum camarote cabe: o anel de baixo precisa estar ligado nos mesmos setores. '}
          Com camarotes, o vão acima do anel de baixo é de no mínimo 4 m (3 m livres + 1 m de laje).
        </p>
      )}
    </div>
  )
}
