// "Lados com medidas próprias" (phase 26): a straight side of a tier can have its own rows,
// rake and setback. It only changes the spec through the store actions.

import { isSectionBuilt, type PlanLayout } from '../core/sectionPlan'
import { activeOverride, isTopAtSide, SIDE_CORNERS } from '../core/sectionOverride'
import { placementKey, type Section, type SectionOverride, type Tier } from '../core/spec'
import {
  C_VALUE_OPTIONS,
  lowerSetbackRange,
  rakeChanges,
  riserHeightChanges,
  stepAngleDegrees,
  TIER_LIMITS,
  topRiserRange,
  upperSetbackRange,
} from '../core/tierLimits'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatCentimeters, formatInteger, formatMeters } from './format'
import { sectionName } from './labels'
import SliderControl from './SliderControl'

const RAKE_OPTIONS: { value: Tier['rake']; label: string }[] = [
  { value: 'constant', label: 'Constante' },
  { value: 'progressive', label: 'Progressiva' },
  { value: 'cvalue', label: 'Pela visão' },
]

/** Names of the C values (REFERENCIAS.md §1: 60 mínimo, 90 preferível, 120 ótimo). */
const C_VALUE_NAMES: Record<(typeof C_VALUE_OPTIONS)[number], string> = { 60: 'Mínima', 90: 'Boa', 120: 'Ótima' }

interface Props {
  /** The tier as stored in the spec. */
  tier: Tier
  /** The tier right below (upper tiers only). */
  below?: Tier
  layout: PlanLayout
}

export default function SectionOverrideControls({ tier, below, layout }: Props) {
  const allTiers = useStadiumStore((state) => state.spec.tiers)
  const runoff = useStadiumStore((state) => state.spec.field.runoff)
  const setOn = useStadiumStore((state) => state.setSectionOverrideOn)
  const setOverride = useStadiumStore((state) => state.setSectionOverride)
  const sides = tier.sections.filter((section) => section.placement.kind === 'side' && isSectionBuilt(section, layout))
  if (sides.length === 0) return null
  // Corners that stay open because a side next to them is different (step 1 rule; see sectionOverride.ts).
  const openCorners =
    layout.shape !== 'rectangular' &&
    sides.some((section) => activeOverride(allTiers, tier, placementKey(section.placement)) !== undefined)

  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Lados com medidas próprias</span>
      <p className="slider-control__hint">
        Um lado pode ter fileiras, inclinação e distância diferentes do resto do anel.
      </p>
      <div className="choice-rows">
        {sides.map((section) => (
          <SideOverride
            key={section.id}
            tier={tier}
            below={below}
            section={section}
            runoff={runoff}
            onlyTop={!isTopAtSide(allTiers, tier, placementKey(section.placement))}
            onToggle={(on) => setOn(tier.id, section.id, on)}
            onChange={(changes) => setOverride(tier.id, section.id, changes)}
          />
        ))}
      </div>
      {openCorners && (
        <p className="slider-control__hint">Os cantos ao lado de um lado diferente ficam abertos (por enquanto).</p>
      )}
    </div>
  )
}

function SideOverride({
  tier,
  below,
  section,
  runoff,
  onlyTop,
  onToggle,
  onChange,
}: {
  tier: Tier
  below?: Tier
  section: Section
  runoff: number
  /** A tier above stands on this side: the override does not count yet. */
  onlyTop: boolean
  onToggle: (on: boolean) => void
  onChange: (changes: Partial<SectionOverride>) => void
}) {
  const own = section.override
  // The side as it would be: the tier with the side's values.
  const side = { ...tier, ...own }
  const isLower = tier.level === 0
  const angle = Math.round(stepAngleDegrees(side.riserHeight, side.rowDepth))
  const topAngle = Math.round(stepAngleDegrees(side.topRiserHeight, side.rowDepth))
  const key = placementKey(section.placement) as keyof typeof SIDE_CORNERS

  return (
    <div className="choice-rows__item">
      <label className="choice-rows__check">
        <input type="checkbox" checked={own !== undefined} onChange={(event) => onToggle(event.target.checked)} />
        {sectionName(section.placement)} diferente
      </label>
      {own && onlyTop && (
        <p className="slider-control__hint">
          Por enquanto, só vale no anel mais alto deste lado: há um anel em cima dele. Desligue esse lado no anel de cima
          para usar.
        </p>
      )}
      {own && (
        <div className="choice-rows__sub" data-side={key}>
          <SliderControl
            label="Fileiras"
            value={side.rows}
            range={TIER_LIMITS.rows}
            format={formatInteger}
            onChange={(rows) => onChange({ rows })}
          />
          <div className="segmented" role="group" aria-label={`Tipo de inclinação: ${sectionName(section.placement)}`}>
            {RAKE_OPTIONS.map((option) => (
              <button
                key={option.value}
                type="button"
                className="segmented__button"
                aria-pressed={side.rake === option.value}
                onClick={() => side.rake !== option.value && onChange(rakeChanges(side, option.value))}
              >
                {option.label}
              </button>
            ))}
          </div>
          {side.rake === 'cvalue' ? (
            <div className="segmented" role="group" aria-label={`Qualidade da visão: ${sectionName(section.placement)}`}>
              {C_VALUE_OPTIONS.map((cValue) => (
                <button
                  key={cValue}
                  type="button"
                  className="segmented__button"
                  aria-pressed={(side.cValue ?? 90) === cValue}
                  title={`${cValue} mm`}
                  onClick={() => onChange({ cValue })}
                >
                  {C_VALUE_NAMES[cValue]}
                </button>
              ))}
            </div>
          ) : (
            <SliderControl
              label={side.rake === 'progressive' ? 'Altura do degrau embaixo' : 'Altura do degrau'}
              value={side.riserHeight}
              range={TIER_LIMITS.riserHeight}
              format={(v) => `${formatCentimeters(v)} (${angle}°)`}
              onChange={(riserHeight) => onChange(riserHeightChanges(side, riserHeight))}
            />
          )}
          {side.rake === 'progressive' && (
            <SliderControl
              label="Altura do degrau no alto"
              value={side.topRiserHeight}
              range={topRiserRange(side.riserHeight)}
              format={(v) => `${formatCentimeters(v)} (${topAngle}°)`}
              onChange={(topRiserHeight) => onChange({ topRiserHeight })}
            />
          )}
          {isLower ? (
            <SliderControl
              label="Distância do campo"
              value={side.setback}
              range={lowerSetbackRange(runoff)}
              format={formatMeters}
              onChange={(setback) => onChange({ setback })}
            />
          ) : (
            <SliderControl
              label={side.setback < 0 ? 'Balanço sobre o anel de baixo' : 'Recuo atrás do anel de baixo'}
              value={side.setback}
              range={below ? upperSetbackRange(below) : TIER_LIMITS.upperSetback}
              format={(v) => (v < 0 ? `${formatMeters(-v)} à frente` : formatMeters(v))}
              hint={side.setback < 0 ? 'Com balanço, o vão acima do anel de baixo fica com no mínimo 4 m.' : undefined}
              onChange={(setback) => onChange({ setback })}
            />
          )}
        </div>
      )}
    </div>
  )
}
