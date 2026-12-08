// "Paredão de camarotes" (phase 26): floors of boxes stacked behind a straight side of this tier.
// It only changes the spec through the store actions.

import { BOX_WALL_DEFAULT_FLOORS, BOX_WALL_FLOORS, isBoxWallActive } from '../core/boxWall'
import { isSectionBuilt, type PlanLayout } from '../core/sectionPlan'
import type { Section, SectionBoxWall, Tier } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatInteger } from './format'
import { sectionName } from './labels'
import SliderControl from './SliderControl'

const STYLE_OPTIONS: { value: SectionBoxWall['style'] | 'none'; label: string }[] = [
  { value: 'none', label: 'Sem paredão' },
  { value: 'glass', label: 'Vidro contínuo' },
  { value: 'balcony', label: 'Com sacada' },
  { value: 'recessed', label: 'Recuado' },
]

interface Props {
  tier: Tier
  layout: PlanLayout
}

export default function BoxWallControls({ tier, layout }: Props) {
  const allTiers = useStadiumStore((state) => state.spec.tiers)
  const setWall = useStadiumStore((state) => state.setSectionBoxWall)
  const sides = tier.sections.filter((section) => section.placement.kind === 'side' && isSectionBuilt(section, layout))
  if (sides.length === 0) return null
  const hasAbove = allTiers.some((other) => other.level > tier.level)

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Paredão de camarotes</span>
      <p className="slider-control__hint">
        Andares de camarotes empilhados numa parede reta, logo atrás da última fileira do lado.
        {hasAbove && ' Os anéis de cima deixam de ser construídos nesse lado (o paredão fica no lugar deles).'}
      </p>
      <div className="choice-rows">
        {sides.map((section) => (
          <WallRow
            key={section.id}
            section={section}
            active={isBoxWallActive(allTiers, tier, section, layout)}
            onChange={(wall) => setWall(tier.id, section.id, wall)}
          />
        ))}
      </div>
    </div>
  )
}

function WallRow({ section, active, onChange }: { section: Section; active: boolean; onChange: (wall: SectionBoxWall | null) => void }) {
  const wall = section.boxWall
  return (
    <div className="choice-rows__item">
      <label className="choice-rows__row">
        <span>{sectionName(section.placement)}</span>
        <select
          value={wall?.style ?? 'none'}
          onChange={(event) => {
            const style = event.target.value as SectionBoxWall['style'] | 'none'
            onChange(style === 'none' ? null : { floors: wall?.floors ?? BOX_WALL_DEFAULT_FLOORS, style })
          }}
        >
          {STYLE_OPTIONS.map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
      </label>
      {wall && (
        <div className="choice-rows__sub" data-wall={section.placement.kind === 'side' ? section.placement.side : undefined}>
          <SliderControl
            label="Andares"
            value={wall.floors}
            // 1 to 4 floors: REFERENCIAS.md, section 6 (Paredão de camarotes).
            range={{ ...BOX_WALL_FLOORS, step: 1 }}
            format={formatInteger}
            onChange={(floors) => onChange({ ...wall, floors })}
          />
          {!active && (
            <p className="slider-control__hint">
              Não aparece: um anel de cima está ligado neste lado. Desligue esse lado nos anéis de cima.
            </p>
          )}
        </div>
      )}
    </div>
  )
}
