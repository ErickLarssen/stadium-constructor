// Seat color of each enabled side/corner of one tier, inside "Mais opções".
// A section without its own color uses the tier color or pattern, or the club seat color.
// A section with its own color is all in that color (the tier pattern does not paint it).

import { isSectionBuilt, type PlanLayout } from '../core/sectionPlan'
import type { Tier } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import { sectionName } from './labels'

export default function SectionSeatColors({ tier, layout }: { tier: Tier; layout: PlanLayout }) {
  const defaultColor = useStadiumStore((state) => state.spec.meta.colors.seat)
  const setSectionSeatColor = useStadiumStore((state) => state.setSectionSeatColor)
  // Only the sections really built in this layout (e.g. no corners in a rectangular stadium or an open end).
  const enabled = tier.sections.filter((section) => isSectionBuilt(section, layout))

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Cor das cadeiras por setor</span>
      {enabled.length === 0 && <p className="slider-control__hint">Nenhum lado ou canto ligado.</p>}
      {enabled.map((section) => (
        <ColorField
          key={section.id}
          label={sectionName(section.placement)}
          value={section.seatColor ?? tier.seatColor ?? defaultColor}
          onChange={(color) => setSectionSeatColor(tier.id, section.id, color)}
        >
          {section.seatColor && (
            <button
              type="button"
              className="link-button"
              title="Voltar à cor (ou padrão) do anel"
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
