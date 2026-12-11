// "Tipo de setor" of one tier: popular or VIP for each side/corner, and the
// tribuna de honra (a block of wider seats in the middle of a straight side).
// It only changes the spec through the store actions.

import { sectionZone, STANDING_DENSITY, TRIBUNE_WIDTH, ZONE_SEAT_MODEL, ZONE_SEAT_WIDTH } from '../core/seating'
import { SEAT_MODELS } from '../core/seatModels'
import { isSectionBuilt, type PlanLayout } from '../core/sectionPlan'
import type { SeatModel, Tier } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatCentimeters, formatMeters } from './format'
import ColorField from './ColorField'
import { SEAT_MODEL_NAMES, sectionName } from './labels'
import SliderControl from './SliderControl'

export default function SectionSeatingControls({ tier, layout }: { tier: Tier; layout: PlanLayout }) {
  const setSectionSeating = useStadiumStore((state) => state.setSectionSeating)
  const setSectionTribune = useStadiumStore((state) => state.setSectionTribune)
  const setSectionSeatModel = useStadiumStore((state) => state.setSectionSeatModel)
  const setTribuneColor = useStadiumStore((state) => state.setTribuneColor)
  const secondaryColor = useStadiumStore((state) => state.spec.meta.colors.secondary)
  // Only the sections really built in this layout.
  const built = tier.sections.filter((section) => isSectionBuilt(section, layout))

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Tipo de setor</span>
      <p className="slider-control__hint">
        Popular: cadeiras de {formatCentimeters(ZONE_SEAT_WIDTH.popular)}. VIP: {formatCentimeters(ZONE_SEAT_WIDTH.vip)}.
        Tribuna de honra: {formatCentimeters(ZONE_SEAT_WIDTH.tribune)}, no meio de um lado, sempre com poltronas. O
        espaço para as pernas é a profundidade do degrau do anel. Em pé: sem cadeiras, com uma barra de apoio na frente de cada
        fileira; cabem até {String(STANDING_DENSITY).replace('.', ',')} pessoas por m² (o máximo das normas), quase o dobro de público no mesmo espaço.
      </p>
      {built.length === 0 && <p className="slider-control__hint">Nenhum lado ou canto ligado.</p>}
      <div className="choice-rows">
        {built.map((section) => (
          <div key={section.id} className="choice-rows__item">
            <label className="choice-rows__row">
              <span>{sectionName(section.placement)}</span>
              <select
                value={section.seating ?? 'popular'}
                onChange={(event) => setSectionSeating(tier.id, section.id, event.target.value as 'popular' | 'vip' | 'standing')}
              >
                <option value="popular">Popular</option>
                <option value="vip">VIP</option>
                <option value="standing">Em pé</option>
              </select>
            </label>
            {section.seating !== 'standing' && (
            <label className="choice-rows__row choice-rows__row--sub">
              <span>Cadeira</span>
              <select
                value={section.seatModel ?? 'default'}
                onChange={(event) => {
                  const value = event.target.value
                  setSectionSeatModel(tier.id, section.id, value === 'default' ? null : (value as SeatModel))
                }}
              >
                <option value="default">Padrão do tipo ({SEAT_MODEL_NAMES[ZONE_SEAT_MODEL[sectionZone(section)]]})</option>
                {SEAT_MODELS.map((model) => (
                  <option key={model} value={model}>
                    {SEAT_MODEL_NAMES[model]}
                  </option>
                ))}
              </select>
            </label>
            )}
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
            {section.tribune && (
              <ColorField
                label="Cor da tribuna"
                value={section.tribune.color ?? secondaryColor}
                onChange={(color) => setTribuneColor(tier.id, section.id, color)}
              >
                {section.tribune.color && (
                  <button
                    type="button"
                    className="link-button"
                    title="Voltar à cor secundária do clube"
                    onClick={(event) => {
                      // Inside a <label>: do not open the color picker.
                      event.preventDefault()
                      setTribuneColor(tier.id, section.id, null)
                    }}
                  >
                    usar padrão
                  </button>
                )}
              </ColorField>
            )}
          </div>
        ))}
      </div>
    </div>
  )
}
