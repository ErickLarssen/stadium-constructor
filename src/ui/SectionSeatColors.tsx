// Seat color of each enabled side/corner of one tier, inside "Mais opções".
// A section without its own color uses the club seat color.

import type { Tier } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import { sectionName } from './labels'

export default function SectionSeatColors({ tier }: { tier: Tier }) {
  const defaultColor = useStadiumStore((state) => state.spec.meta.colors.seat)
  const setSectionSeatColor = useStadiumStore((state) => state.setSectionSeatColor)
  const enabled = tier.sections.filter((section) => section.enabled)

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Cor das cadeiras por setor</span>
      {enabled.length === 0 && <p className="slider-control__hint">Nenhum lado ou canto ligado.</p>}
      {enabled.map((section) => (
        <ColorField
          key={section.id}
          label={sectionName(section.placement)}
          value={section.seatColor ?? defaultColor}
          onChange={(color) => setSectionSeatColor(tier.id, section.id, color)}
        >
          {section.seatColor && (
            <button
              type="button"
              className="link-button"
              title="Voltar à cor padrão das cadeiras"
              onClick={(event) => {
                // Inside a <label>: do not open the color picker.
                event.preventDefault()
                setSectionSeatColor(tier.id, section.id, null)
              }}
            >
              usar padrão
            </button>
          )}
        </ColorField>
      ))}
    </div>
  )
}
