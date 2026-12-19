// The controls of one tier (ring): a collapsible card with sliders, the
// sides/corners map and the "Mais opções" (advanced) area.
// It only changes the spec through the store actions.

import { useMemo } from 'react'
import type { Tier } from '../core/spec'
import { resolveTiers } from '../core/tierLayout'
import {
  C_VALUE_OPTIONS,
  lowerSetbackRange,
  rakeChanges,
  riserHeightChanges,
  stepAngleDegrees,
  stepRange,
  TIER_LIMITS,
  topRiserRange,
  upperBaseHeightRange,
  upperSetbackChanges,
  upperSetbackRange,
} from '../core/tierLimits'
import { sectionsLayout } from '../core/sectionPlan'
import { hasFrontRing, ringAreaCValues } from '../core/frontRing'
import { aisleEveryRange, rowDepthRange } from '../core/feasibility'
import { useFeasibilityStore } from '../store/useFeasibilityStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatCentimeters, formatInteger, formatMeters, formatMetersPrecise } from './format'
import { tierName } from './labels'
import BoxControls from './BoxControls'
import SectionSeatColors from './SectionSeatColors'
import TierSeatColors from './TierSeatColors'
import SectionOverrideControls from './SectionOverrideControls'
import BoxWallControls from './BoxWallControls'
import SectionSeatingControls from './SectionSeatingControls'
import SectionToggles from './SectionToggles'
import SliderControl from './SliderControl'

const RAKE_OPTIONS: { value: Tier['rake']; label: string }[] = [
  { value: 'constant', label: 'Constante' },
  { value: 'progressive', label: 'Progressiva' },
  { value: 'cvalue', label: 'Pela visão' },
]

/** Names of the C values (REFERENCIAS.md §1: 60 mínimo, 90 preferível, 120 ótimo). */
const C_VALUE_NAMES: Record<(typeof C_VALUE_OPTIONS)[number], string> = { 60: 'Mínima', 90: 'Boa', 120: 'Ótima' }

interface TierControlsProps {
  /** The tier as stored in the spec (upper tiers: relative setback/baseHeight). */
  tier: Tier
  /** The tier right below (upper tiers only): limits how far this one can overhang. */
  below?: Tier
  tierCount: number
  /** Seats in this tier. */
  capacity: number
  /** Boxes (camarotes) in this tier. */
  boxCount: number
  isTop: boolean
  expanded: boolean
  onToggleExpanded: () => void
}

export default function TierControls({
  tier,
  below,
  tierCount,
  capacity,
  boxCount,
  isTop,
  expanded,
  onToggleExpanded,
}: TierControlsProps) {
  const runoff = useStadiumStore((state) => state.spec.field.runoff)
  // "Seguir normas" (phase 23): the step depth and aisle sliders stop at the norm.
  const followNorms = useFeasibilityStore((state) => state.followNorms)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const layout = sectionsLayout(layoutSpec)
  const updateTier = useStadiumStore((state) => state.updateTier)
  const setSectionEnabled = useStadiumStore((state) => state.setSectionEnabled)
  const removeTopTier = useStadiumStore((state) => state.removeTopTier)

  const isLower = tier.level === 0
  // Phase 42: the remodeled lower ring is calculated (rows, steps, distance): its card only says how it is.
  const remodeled = isLower && hasFrontRing({ layout: layoutSpec })
  const name = tierName(tier.level, tierCount)
  const angle = Math.round(stepAngleDegrees(tier.riserHeight, tier.rowDepth))
  const topAngle = Math.round(stepAngleDegrees(tier.topRiserHeight, tier.rowDepth))
  const progressive = tier.rake === 'progressive'
  const byView = tier.rake === 'cvalue'
  // C value rake: the steps depend on where the tier really is (resolved), so show the range they got.
  const allTiers = useStadiumStore((state) => state.spec.tiers)
  const steps = useMemo(() => {
    if (!byView) return null
    const resolved = resolveTiers(allTiers).find((t) => t.id === tier.id)
    return resolved ? stepRange(resolved) : null
  }, [byView, allTiers, tier.id])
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
          <span className="tier-card__capacity">
            {formatInteger(capacity)} lugares{boxCount > 0 && ` · ${formatInteger(boxCount)} camarotes`}
          </span>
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
          {remodeled ? (
            <RemodeledRingSummary tier={tier} />
          ) : (
          <>
          <SliderControl
            label="Fileiras"
            value={tier.rows}
            range={TIER_LIMITS.rows}
            format={formatInteger}
            onChange={(rows) => updateTier(tier.id, { rows })}
          />
          <div className="tier-card__group">
            <span className="tier-card__label">Inclinação</span>
            <div className="segmented" role="group" aria-label="Tipo de inclinação">
              {RAKE_OPTIONS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className="segmented__button"
                  aria-pressed={tier.rake === option.value}
                  onClick={() => tier.rake !== option.value && updateTier(tier.id, rakeChanges(tier, option.value))}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>
          {byView && (
            <div className="tier-card__group">
              <span className="tier-card__label">Qualidade da visão (valor C)</span>
              <div className="segmented" role="group" aria-label="Qualidade da visão">
                {C_VALUE_OPTIONS.map((cValue) => (
                  <button
                    key={cValue}
                    type="button"
                    className="segmented__button"
                    aria-pressed={(tier.cValue ?? 90) === cValue}
                    title={`${cValue} mm`}
                    onClick={() => updateTier(tier.id, { cValue })}
                  >
                    {C_VALUE_NAMES[cValue]}
                  </button>
                ))}
              </div>
              <p className="slider-control__hint">
                Cada degrau é calculado para quem está atrás ver a linha do campo {tier.cValue ?? 90} mm acima dos olhos
                de quem está na frente (FIFA 2.3, Green Guide 12.3).
                {steps &&
                  ` Degraus de ${formatCentimeters(steps.low)} a ${formatCentimeters(steps.high)} (${Math.round(steps.lowAngle)}° a ${Math.round(steps.highAngle)}°).`}
              </p>
            </div>
          )}
          {!byView && (
            <SliderControl
              label={progressive ? "Altura do degrau embaixo" : "Altura do degrau"}
              value={tier.riserHeight}
              range={TIER_LIMITS.riserHeight}
              format={(v) => `${formatCentimeters(v)} (${angle}°)`}
              hint={
                progressive
                  ? "Primeira fileira. Os degraus crescem aos poucos até a última."
                  : "Quanto mais alto o degrau, mais inclinada a arquibancada."
              }
              onChange={(riserHeight) => updateTier(tier.id, riserHeightChanges(tier, riserHeight))}
            />
          )}
          {progressive && (
            <SliderControl
              label="Altura do degrau no alto"
              value={tier.topRiserHeight}
              range={topRiserRange(tier.riserHeight)}
              format={(v) => `${formatCentimeters(v)} (${topAngle}°)`}
              hint="Última fileira: mais íngreme, para quem senta atrás ver por cima de quem está na frente."
              onChange={(topRiserHeight) => updateTier(tier.id, { topRiserHeight })}
            />
          )}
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
                label={tier.setback < 0 ? 'Balanço sobre o anel de baixo' : 'Recuo atrás do anel de baixo'}
                value={tier.setback}
                range={below ? upperSetbackRange(below) : TIER_LIMITS.upperSetback}
                format={(v) => (v < 0 ? `${formatMeters(-v)} à frente` : formatMeters(v))}
                hint="Arraste para a esquerda para o anel avançar por cima do anel de baixo (balanço)."
                onChange={(setback) => updateTier(tier.id, upperSetbackChanges(tier, setback))}
              />
              <SliderControl
                label="Vão acima do anel de baixo"
                value={tier.baseHeight}
                range={upperBaseHeightRange(tier.setback, tier.boxes !== undefined)}
                format={formatMeters}
                hint={
                  tier.setback < 0
                    ? 'Com balanço, no mínimo 4 m: 3 m livres para quem senta embaixo e 1 m de laje.'
                    : tier.boxes
                      ? 'Com camarotes, no mínimo 4 m: 3 m de camarote e 1 m de laje.'
                      : undefined
                }
                onChange={(baseHeight) => updateTier(tier.id, { baseHeight })}
              />
            </>
          )}
          </>
          )}

          <div className="tier-card__group">
            <span className="tier-card__label">Lados e cantos</span>
            <SectionToggles
              sections={tier.sections}
              layout={layout}
              onToggle={(sectionId, enabled) => setSectionEnabled(tier.id, sectionId, enabled)}
            />
          </div>

          {remodeled ? (
            <p className="slider-control__hint">
              Com o anel remodelado, os lados não podem ter medidas próprias: as fileiras dão a volta inteira.
            </p>
          ) : (
            <SectionOverrideControls tier={tier} below={below} layout={layout} />
          )}

          <BoxWallControls tier={tier} layout={layout} />

          <SectionSeatingControls tier={tier} layout={layout} />

          {/* Phase 27, step 2: out of "Mais opções", so people find it (user tests). */}
          <TierSeatColors tier={tier} />
          <SectionSeatColors tier={tier} layout={layout} />

          {!isLower && <BoxControls tier={tier} count={boxCount} />}

          <details className="tier-card__more">
            <summary>Mais opções</summary>
            {!remodeled && (
            <SliderControl
              label="Profundidade do degrau"
              value={tier.rowDepth}
              range={rowDepthRange(tier.rowDepth, followNorms)}
              format={formatMetersPrecise}
              hint="Espaço para as pernas entre uma fileira e outra."
              onChange={(rowDepth) => updateTier(tier.id, { rowDepth })}
            />
            )}
            <SliderControl
              label="Corredor a cada"
              value={tier.aisleEvery}
              range={aisleEveryRange(tier.aisleEvery, followNorms)}
              format={(v) => `${formatInteger(v)} cadeiras`}
              onChange={(aisleEvery) => updateTier(tier.id, { aisleEvery })}
            />
          </details>
        </div>
      )}
    </section>
  )
}

/**
 * Phase 42: the lower ring remodeled without the track. Its rows, steps and first row are calculated
 * (core/frontRing.ts) so that everyone sees the field; here they are only described.
 */
function RemodeledRingSummary({ tier }: { tier: Tier }) {
  const spec = useStadiumStore((state) => state.spec)
  const areas = useMemo(() => ringAreaCValues(spec), [spec])
  const resolved = useMemo(() => resolveTiers(spec.tiers).find((t) => t.id === tier.id), [spec.tiers, tier.id])
  const steps = resolved ? stepRange(resolved) : null
  const side = spec.layout.frontRing?.sideSetback ?? tier.setback
  const worst = areas ? Math.min(...areas.side, ...areas.end, ...areas.corner) : undefined
  return (
    <div className="tier-card__group">
      <span className="tier-card__label">Anel remodelado (sem pista)</span>
      <p className="slider-control__hint">
        {formatInteger(tier.rows)} fileiras em volta toda, da frente (a {formatMeters(side)} das laterais e a{' '}
        {formatMeters(tier.setback)} dos gols) até o fundo do oval.
        {steps && ` Degraus de ${formatCentimeters(steps.low)} a ${formatCentimeters(steps.high)}.`}
        {worst !== undefined && ` Valor C de pelo menos ${formatInteger(Math.floor(worst))} mm em todo o anel.`}
      </p>
      <p className="slider-control__hint">
        Fileiras, degraus e distância são calculados sozinhos para todos verem o campo. Para afastar a 1ª fileira, use
        "Em volta do campo" em "Formato do estádio".
      </p>
    </div>
  )
}
