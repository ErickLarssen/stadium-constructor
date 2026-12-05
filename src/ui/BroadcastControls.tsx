// "Transmissão de TV": the row of TV booths and the main camera platform, at the top of
// the main side (west) of one tier. It only changes the spec through the store actions.

import { BOOTH_COUNT } from '../core/broadcastGeometry'
import { isSectionBuilt, sectionsLayout } from '../core/sectionPlan'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatInteger } from './format'
import { tierName } from './labels'
import SliderControl from './SliderControl'

export default function BroadcastControls() {
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const layoutSpec = useStadiumStore((state) => state.spec.layout)
  const setBroadcastTier = useStadiumStore((state) => state.setBroadcastTier)
  const setBroadcastBooths = useStadiumStore((state) => state.setBroadcastBooths)

  const sorted = [...tiers].sort((a, b) => a.level - b.level)
  const current = sorted.find((tier) => tier.broadcast)
  // The booths need the main side (west) of that tier to be built.
  const layout = sectionsLayout(layoutSpec)
  const westBuilt =
    current?.sections.some((s) => s.placement.kind === 'side' && s.placement.side === 'west' && isSectionBuilt(s, layout)) ?? false

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Transmissão de TV</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Cabines de TV</span>
          <select value={current?.id ?? 'none'} onChange={(event) => setBroadcastTier(event.target.value === 'none' ? null : event.target.value)}>
            <option value="none">Nenhuma</option>
            {sorted.map((tier) => (
              <option key={tier.id} value={tier.id}>
                No alto do {tierName(tier.level, sorted.length).toLowerCase()}
              </option>
            ))}
          </select>
        </label>
      </div>
      {current?.broadcast && (
        <>
          <SliderControl
            label="Número de cabines"
            value={current.broadcast.booths}
            range={BOOTH_COUNT}
            format={formatInteger}
            onChange={setBroadcastBooths}
          />
          <p className="slider-control__hint">
            {westBuilt
              ? 'Ficam no alto da lateral oeste, no meio do campo, com a plataforma da câmera principal no centro. As cadeiras embaixo delas saem da capacidade.'
              : 'Ligue a lateral oeste deste anel: é lá que ficam as cabines.'}
          </p>
        </>
      )}
    </section>
  )
}
