// "Desenhos com as cadeiras" (phase 27, step 3): a text made of seat colors on one straight side of
// one tier. (The stripes are in each tier's seat colors; the crest mosaic is in "Escudo".)
// It only changes the spec through the store action.

import { seatTextFrame, seatTextMaxWidth, roughTextAspect } from '../core/seatText'
import { isSectionBuilt, resolvePlanLayout, sectionPlan } from '../core/sectionPlan'
import { SEAT_TEXT_MAX, type Side } from '../core/spec'
import { resolveTiers, tierAt } from '../core/tierLayout'
import { cleanSeatText, useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import { sectionName, tierName } from './labels'
import NameField from './NameField'

const SIDES: Side[] = ['east', 'west', 'north', 'south']

export default function SeatTextControls() {
  const spec = useStadiumStore((state) => state.spec)
  const update = useStadiumStore((state) => state.updateSeatText)
  const seatText = spec.seatText
  const tiers = resolveTiers(spec.tiers)
  const layout = resolvePlanLayout(spec)
  const crestSpot = spec.crest?.seats

  // Whether the text fits (at least the minimum rows) where it is, with a rough letter width.
  let fits = true
  if (seatText) {
    const tier = tiers.find((t) => t.level === seatText.tier)
    const placement = { kind: 'side', side: seatText.side } as const
    const section = tier?.sections.find((s) => s.placement.kind === 'side' && s.placement.side === seatText.side)
    if (!tier || !section || !isSectionBuilt(section, layout)) fits = false
    else {
      const own = tierAt(tier, placement)
      fits = seatTextFrame(own, roughTextAspect(seatText.text.trim()), seatTextMaxWidth(own, sectionPlan(placement, layout, spec.field))) !== null
    }
  }

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Desenhos com as cadeiras</h2>
      <p className="slider-control__hint">
        As listras ficam em "Padrão" de cada anel e o escudo, em "Escudo". Aqui: um texto formado pelas cadeiras de um lado.
      </p>
      <div className="choice-rows">
        <label className="choice-rows__check">
          <input
            type="checkbox"
            checked={seatText !== undefined}
            onChange={(event) => {
              if (!event.target.checked) return update(null)
              // Starts on a side the crest mosaic does not use.
              const side = SIDES.find((s) => !(crestSpot && crestSpot.side === s && crestSpot.tier === 0)) ?? 'east'
              update({ text: cleanSeatText(spec.meta.clubName || 'CLUBE') || 'CLUBE', side, tier: 0 })
            }}
          />
          Texto com as cadeiras
        </label>
      </div>
      {seatText && (
        <>
          <NameField
            key={seatText.text}
            label={`Texto (até ${SEAT_TEXT_MAX} letras ou números)`}
            value={seatText.text}
            maxLength={SEAT_TEXT_MAX}
            clean={cleanSeatText}
            onCommit={(text) => update({ text })}
          />
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Lado</span>
              <select value={seatText.side} onChange={(event) => update({ side: event.target.value as Side })}>
                {SIDES.map((side) => (
                  <option key={side} value={side} disabled={crestSpot?.side === side && crestSpot.tier === seatText.tier}>
                    {sectionName({ kind: 'side', side })}
                  </option>
                ))}
              </select>
            </label>
            <label className="choice-rows__row">
              <span>Anel</span>
              <select value={seatText.tier} onChange={(event) => update({ tier: Number(event.target.value) as 0 | 1 | 2 })}>
                {tiers.map((tier) => (
                  <option key={tier.id} value={tier.level} disabled={crestSpot?.side === seatText.side && crestSpot.tier === tier.level}>
                    {tierName(tier.level, tiers.length)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ColorField label="Cor das letras" value={seatText.color ?? spec.meta.colors.secondary} onChange={(color) => update({ color })} />
          <p className="slider-control__hint">
            {fits
              ? 'Centrado no lado, lido de pé por quem está no campo. Texto longo fica com letras mais baixas. A tribuna de honra mantém a cor dela.'
              : 'Não cabe aqui: o lado precisa estar ligado e o texto precisa de pelo menos 6 fileiras de altura. Tente um texto mais curto ou um anel mais fundo.'}
          </p>
        </>
      )}
    </section>
  )
}
