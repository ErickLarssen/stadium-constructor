// "Tipo de setor" of one tier: popular or VIP for each side/corner, and the
// tribuna de honra (a block of wider seats in the middle of a straight side).
// It only changes the spec through the store actions.

import { TRIBUNE_WIDTH, ZONE_SEAT_WIDTH } from '../core/seating'
import { isSectionBuilt, type PlanLayout } from '../core/sectionPlan'
import type { Tier } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatCentimeters, formatMeters } from './format'
import { sectionName } from './labels'
import SliderControl from './SliderControl'

export default function SectionSeatingControls({ tier, layout }: { tier: Tier; layout: PlanLayout }) {
  const setSectionSeating = useStadiumStore((state) => state.setSectionSeating)
  const setSectionTribune = useStadiumStore((state) => state.setSectionTribune)
  // Only the sections really built in this layout.
  const built = tier.sections.filter((section) => isSectionBuilt(section, layout))

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Tipo de setor</span>
      <p className="slider-control__hint">
        Popular: cadeiras de {formatCentimeters(ZONE_SEAT_WIDTH.popular)}. VIP: {formatCentimeters(ZONE_SEAT_WIDTH.vip)}.
        Tribuna de honra: {formatCentimeters(ZONE_SEAT_WIDTH.tribune)}, no meio de um lado. O espaço para as pernas é a
        profundidade do degrau do anel.
      </p>
      {built.length === 0 && <p className="slider-control__hint">Nenhum lado ou canto ligado.</p>}
      <div className="choice-rows">
        {built.map((section) => (
          <div key={section.id} className="choice-rows__item">
            <label className="choice-rows__row">
              <span>{sectionName(section.placement)}</span>
              <select
                value={section.seating ?? 'popular'}
                onChange={(event) => setSectionSeating(tier.id, section.id, event.target.value as 'popular' | 'vip')}
              >
                <option value="popular">Popular</option>
                <option value="vip">VIP</option>
              </select>
            </label>
            {section.placement.kind === 'side' && (
              <label className="choice-rows__check">
                <input
                  type="checkbox"
                  checked={section.tribune !== undefined}
                  onChange={(event) =>
                    setSectionTribune(tier.id, section.id, event.target.checked ? TRIBUNE_WIDTH.default : null)
                  }
                />
                Tribuna de honra no meio
              </label>
            )}
            {section.tribune && (
              <SliderControl
                label="Largura da tribuna"
                value={section.tribune.width}
                range={TRIBUNE_WIDTH}
                format={formatMeters}
                onChange={(width) => setSectionTribune(tier.id, section.id, width)}
              />
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
