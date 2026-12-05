// The controls of one tier (ring): a collapsible card with sliders, the
// sides/corners map and the "Mais opções" (advanced) area.
// It only changes the spec through the store actions.

import type { Tier } from '../core/spec'
import { lowerSetbackRange, stepAngleDegrees, TIER_LIMITS } from '../core/tierLimits'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatCentimeters, formatInteger, formatMeters, formatMetersPrecise } from './format'
import { tierName } from './labels'
import SectionSeatColors from './SectionSeatColors'
import SectionToggles from './SectionToggles'
import SliderControl from './SliderControl'

interface TierControlsProps {
  /** The tier as stored in the spec (upper tiers: relative setback/baseHeight). */
  tier: Tier
  tierCount: number
  /** Seats in this tier. */
  capacity: number
  isTop: boolean
  expanded: boolean
  onToggleExpanded: () => void
}

export default function TierControls({ tier, tierCount, capacity, isTop, expanded, onToggleExpanded }: TierControlsProps) {
  const runoff = useStadiumStore((state) => state.spec.field.runoff)
  const updateTier = useStadiumStore((state) => state.updateTier)
  const setSectionEnabled = useStadiumStore((state) => state.setSectionEnabled)
  const removeTopTier = useStadiumStore((state) => state.removeTopTier)

  const isLower = tier.level === 0
  const name = tierName(tier.level, tierCount)
  const angle = Math.round(stepAngleDegrees(tier.riserHeight, tier.rowDepth))
  const panelId = `tier-panel-${tier.id}`

  return (
    <section className="tier-card">
      <div className="tier-card__header">
        <button
          type="button"
          className="tier-card__toggle"
          aria-expanded={expanded}
          aria-controls={panelId}
          onClick={onToggleExpanded}
        >
          <span className="tier-card__chevron" aria-hidden="true">
            {expanded ? '▾' : '▸'}
          </span>
          <span className="tier-card__name">{name}</span>
          <span className="tier-card__capacity">{formatInteger(capacity)} lugares</span>
        </button>
        {isTop && (
          <button
            type="button"
            className="icon-button"
            title={`Remover ${name.toLowerCase()}`}
            aria-label={`Remover ${name.toLowerCase()}`}
            onClick={removeTopTier}
          >
            🗑
          </button>
        )}
      </div>

      {expanded && (
        <div id={panelId} className="tier-card__body">
          <SliderControl
            label="Fileiras"
            value={tier.rows}
            range={TIER_LIMITS.rows}
            format={formatInteger}
            onChange={(rows) => updateTier(tier.id, { rows })}
          />
          <SliderControl
            label="Altura do degrau"
            value={tier.riserHeight}
            range={TIER_LIMITS.riserHeight}
            format={(v) => `${formatCentimeters(v)} (${angle}°)`}
            hint="Quanto mais alto o degrau, mais inclinada a arquibancada."
            onChange={(riserHeight) => updateTier(tier.id, { riserHeight })}
          />
          {isLower ? (
            <>
              <SliderControl
                label="Distância do campo"
                value={tier.setback}
                range={lowerSetbackRange(runoff)}
                format={formatMeters}
                onChange={(setback) => updateTier(tier.id, { setback })}
              />
              <SliderControl
                label="Altura da 1ª fileira"
                value={tier.baseHeight}
                range={TIER_LIMITS.lowerBaseHeight}
                format={formatMeters}
                onChange={(baseHeight) => updateTier(tier.id, { baseHeight })}
              />
            </>
          ) : (
            <>
              <SliderControl
                label="Recuo atrás do anel de baixo"
                value={tier.setback}
                range={TIER_LIMITS.upperSetback}
                format={formatMeters}
                onChange={(setback) => updateTier(tier.id, { setback })}
              />
              <SliderControl
                label="Vão acima do anel de baixo"
                value={tier.baseHeight}
                range={TIER_LIMITS.upperBaseHeight}
                format={formatMeters}
                onChange={(baseHeight) => updateTier(tier.id, { baseHeight })}
              />
            </>
          )}

          <div className="tier-card__group">
            <span className="tier-card__label">Lados e cantos</span>
            <SectionToggles
              sections={tier.sections}
              onToggle={(sectionId, enabled) => setSectionEnabled(tier.id, sectionId, enabled)}
            />
          </div>

          <details className="tier-card__more">
            <summary>Mais opções</summary>
            <SliderControl
              label="Profundidade do degrau"
              value={tier.rowDepth}
              range={TIER_LIMITS.rowDepth}
              format={formatMetersPrecise}
              hint="Espaço para as pernas entre uma fileira e outra."
              onChange={(rowDepth) => updateTier(tier.id, { rowDepth })}
            />
            <SliderControl
              label="Corredor a cada"
              value={tier.aisleEvery}
              range={TIER_LIMITS.aisleEvery}
              format={(v) => `${formatInteger(v)} cadeiras`}
              onChange={(aisleEvery) => updateTier(tier.id, { aisleEvery })}
            />
            <SectionSeatColors tier={tier} />
          </details>
        </div>
      )}
    </section>
  )
}
