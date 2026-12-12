// The "Cobertura" section of the editor panel: coverage of the whole stadium,
// coverage of each section ("Escolher por setor") and color.
// It only changes the spec through the store actions.

import { hasCrown, roofLook, roofPalette, ROOFS } from '../core/catalog/roofs'
import { hasRetractableSupport } from '../core/retractableRoof'
import { ALL_PLACEMENTS, stadiumRoofSpans } from '../core/roofGeometry'
import { resolveTiers } from '../core/tierLayout'
import { isSectionBuilt, resolvePlanLayout, sectionsLayout } from '../core/sectionPlan'
import { placementKey, type Roof, type PlainRoofStyle, type RoofCoverage } from '../core/spec'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import { sectionName } from './labels'
import RoofPointControls from './RoofPointControls'

const OPTIONS: { value: RoofCoverage; label: string }[] = [
  { value: 'none', label: 'Nenhuma' },
  { value: 'partial', label: 'Parcial' },
  { value: 'full', label: 'Total' },
]

const HINTS: Record<Roof['coverage'], string> = {
  none: 'Estádio a céu aberto.',
  partial: 'Cobre a metade de trás das arquibancadas.',
  full: 'Cobre todas as fileiras, até a frente.',
}

const LABELS: Record<RoofCoverage, string> = { none: 'Nenhuma', partial: 'Parcial', full: 'Total' }

const STYLE_OPTIONS: { value: PlainRoofStyle; label: string; hint: string }[] = [
  { value: 'flat', label: 'Laje plana', hint: 'Laje de concreto, levemente inclinada para o campo.' },
  { value: 'metal', label: 'Metálica', hint: 'Chapa fina de aço, com a borda da frente dobrada (calha).' },
  { value: 'membrane', label: 'Membrana tensionada', hint: 'Lona esticada entre nervuras de aço, em ondas.' },
  { value: 'arch', label: 'Em arco', hint: 'Cobertura curva, mais alta no meio.' },
]

const STRUCTURE_OPTIONS: { value: 'none' | 'truss' | 'masts'; label: string; hint: string }[] = [
  { value: 'none', label: 'Nenhuma', hint: 'A parede atrás da última fileira segura a cobertura.' },
  { value: 'truss', label: 'Treliças', hint: 'Vigas de aço em treliça embaixo da cobertura, uma a cada 8 m.' },
  { value: 'masts', label: 'Mastros e cabos', hint: 'Mastros atrás das arquibancadas, com cabos de aço que seguram a cobertura.' },
]

export default function RoofControls() {
  const roof = useStadiumStore((state) => state.spec.roof)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const setRoofCoverage = useStadiumStore((state) => state.setRoofCoverage)
  const setSectionRoofCoverage = useStadiumStore((state) => state.setSectionRoofCoverage)
  const setRoofColor = useStadiumStore((state) => state.setRoofColor)
  const setRoofStyle = useStadiumStore((state) => state.setRoofStyle)
  const setRoofDesign = useStadiumStore((state) => state.setRoofDesign)
  const updateRoofDesign = useStadiumStore((state) => state.updateRoofDesign)
  const colors = useStadiumStore((state) => state.spec.meta.colors)
  const setRoofMaterial = useStadiumStore((state) => state.setRoofMaterial)
  const setRoofStructure = useStadiumStore((state) => state.setRoofStructure)
  const setRoofReach = useStadiumStore((state) => state.setRoofReach)
  const setRetractable = useStadiumStore((state) => state.setRetractable)
  const setRoofClosed = useStadiumStore((state) => state.setRoofClosed)
  const field = useStadiumStore((state) => state.spec.field)
  // A roof of the catalogue (phase 30), or null for the plain styles.
  const look = roofLook(roof)
  const design = typeof look === 'string' ? null : look
  const palette = design && roofPalette(design, roof, colors)
  // The retractable roof rests on the roofs of both touchline sides (east and west).
  const retractableSupported = hasRetractableSupport(
    stadiumRoofSpans(resolveTiers(tiers), roof, resolvePlanLayout({ layout: layoutSpec, tiers, field })),
  )
  const crowned = hasCrown(roof)
  // Roof per tier: with 2 tiers, "all" or "only the upper one"; with 3, also "upper and middle".
  // A reach as big as the number of tiers means all of them.
  const reach = roof.reach !== undefined && roof.reach < tiers.length ? roof.reach : null
  const reachOptions: { value: number | null; label: string }[] = [
    { value: null, label: 'Todos os anéis' },
    ...(tiers.length >= 3 ? [{ value: 2, label: 'Anel superior e intermediário' }] : []),
    ...(tiers.length >= 2 ? [{ value: 1, label: 'Só o anel superior' }] : []),
  ]

  // Only the sides and corners that have stands in some tier can get a roof.
  const layout = sectionsLayout(layoutSpec)
  const placements = ALL_PLACEMENTS.filter((placement) =>
    tiers.some((tier) =>
      tier.sections.some((section) => isSectionBuilt(section, layout) && placementKey(section.placement) === placementKey(placement)),
    ),
  )
  const own = roof.sectionCoverage ?? {}
  const hasOwn = Object.keys(own).length > 0
  const anyRoof = roof.coverage !== 'none' || Object.values(own).some((coverage) => coverage !== 'none')

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Cobertura</h2>
      <div className="segmented" role="group" aria-label="Tipo de cobertura">
        {OPTIONS.map((option) => (
          <button
            key={option.value}
            type="button"
            className="segmented__button"
            aria-pressed={roof.coverage === option.value}
            onClick={() => setRoofCoverage(option.value)}
          >
            {option.label}
          </button>
        ))}
      </div>
      <p className="slider-control__hint">
        {HINTS[roof.coverage]}
        {hasOwn && ' Alguns setores têm a sua própria (veja abaixo).'}
      </p>

      {placements.length > 0 && (
        <details className="tier-card__more">
          <summary>Escolher por setor</summary>
          <p className="slider-control__hint">
            Cada setor pode ter a sua cobertura. A cobertura sempre sai de uma parede atrás da última fileira.
          </p>
          <div className="choice-rows">
            {placements.map((placement) => {
              const key = placementKey(placement)
              return (
                <label key={key} className="choice-rows__row">
                  <span>{sectionName(placement)}</span>
                  <select
                    value={own[key] ?? 'same'}
                    onChange={(event) => {
                      const value = event.target.value
                      setSectionRoofCoverage(key, value === 'same' ? null : (value as RoofCoverage))
                    }}
                  >
                    <option value="same">Igual ao estádio ({LABELS[roof.coverage]})</option>
                    {OPTIONS.map((option) => (
                      <option key={option.value} value={option.value}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              )
            })}
          </div>
        </details>
      )}

      {anyRoof && (
        <>
          {tiers.length >= 2 && (
            <>
              <div className="choice-rows">
                <label className="choice-rows__row">
                  <span>Cobre até</span>
                  <select
                    value={reach ?? 'all'}
                    onChange={(event) => setRoofReach(event.target.value === 'all' ? null : Number(event.target.value))}
                  >
                    {reachOptions.map((option) => (
                      <option key={option.value ?? 'all'} value={option.value ?? 'all'}>
                        {option.label}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <p className="slider-control__hint">
                {reach === null
                  ? 'A cobertura chega até a frente do anel inferior.'
                  : 'A cobertura sai do alto e chega só até a frente dos anéis escolhidos; os de baixo ficam a céu aberto.'}
              </p>
            </>
          )}
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Estilo</span>
              <select
                value={roof.design ?? roof.style}
                onChange={(event) => {
                  const value = event.target.value
                  if (ROOFS.some((option) => option.id === value)) setRoofDesign(value)
                  else setRoofStyle(value as PlainRoofStyle)
                }}
              >
                <optgroup label="Básicas">
                  {STYLE_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </optgroup>
                <optgroup label="Catálogo">
                  {ROOFS.map((option) => (
                    <option key={option.id} value={option.id}>
                      {option.name}
                    </option>
                  ))}
                </optgroup>
              </select>
            </label>
          </div>
          <p className="slider-control__hint">{design?.hint ?? STYLE_OPTIONS.find((option) => option.value === roof.style)?.hint}</p>
          {!design && (
          <div className="segmented" role="group" aria-label="Material da cobertura">
            {(['opaque', 'translucent'] as const).map((material) => (
              <button
                key={material}
                type="button"
                className="segmented__button"
                aria-pressed={(roof.material ?? 'opaque') === material}
                onClick={() => setRoofMaterial(material)}
              >
                {material === 'opaque' ? 'Opaca' : 'Translúcida'}
              </button>
            ))}
          </div>
          )}
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Estrutura aparente</span>
              <select
                value={roof.structure ?? 'none'}
                onChange={(event) => setRoofStructure(event.target.value as 'none' | 'truss' | 'masts')}
              >
                {STRUCTURE_OPTIONS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <p className="slider-control__hint">{STRUCTURE_OPTIONS.find((option) => option.value === (roof.structure ?? 'none'))?.hint}</p>
          <div className="choice-rows">
            <label className="choice-rows__check">
              <input
                type="checkbox"
                checked={roof.retractable !== undefined}
                disabled={(!retractableSupported || crowned) && roof.retractable === undefined}
                onChange={(event) => setRetractable(event.target.checked)}
              />
              Cobertura retrátil sobre o campo
            </label>
          </div>
          {roof.retractable && retractableSupported && (
            <div className="segmented" role="group" aria-label="Cobertura retrátil">
              {([false, true] as const).map((closed) => (
                <button
                  key={String(closed)}
                  type="button"
                  className="segmented__button"
                  aria-pressed={roof.retractable?.closed === closed}
                  onClick={() => setRoofClosed(closed)}
                >
                  {closed ? 'Fechada' : 'Aberta'}
                </button>
              ))}
            </div>
          )}
          <p className="slider-control__hint">
            {crowned
              ? 'A estrutura alta deste modelo ocupa o lugar dos painéis retráteis.'
              : retractableSupported
              ? 'Dois painéis deslizam sobre trilhos apoiados nas coberturas das laterais leste e oeste.'
              : 'Para a cobertura retrátil, as laterais leste e oeste precisam ter cobertura: os trilhos se apoiam nelas.'}
          </p>
          <RoofPointControls />
          {palette ? (
            <>
              <ColorField label="Cor principal da cobertura" value={palette.main} onChange={(main) => updateRoofDesign({ main })} />
              <ColorField label="Segunda cor da cobertura" value={palette.accent} onChange={(accent) => updateRoofDesign({ accent })} />
              {(roof.main || roof.accent) && (
                <div className="choice-rows">
                  <button type="button" className="button" onClick={() => updateRoofDesign({ main: null, accent: null })}>
                    Voltar às cores do modelo
                  </button>
                </div>
              )}
            </>
          ) : (
            <ColorField label="Cor da cobertura" value={roof.color} onChange={setRoofColor} />
          )}
        </>
      )}
    </section>
  )
}
