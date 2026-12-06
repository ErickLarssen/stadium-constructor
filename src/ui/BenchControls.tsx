// Substitutes' benches (phase 18): style, seats, seat model, color and distance from the halfway
// line. The limits and the rules come from core/benches.ts. It only reads and changes the
// StadiumSpec through the store.

import { useMemo } from 'react'
import { type Benches, type BenchStyle, benchesToTurnOn, distanceLimits, MAX_BENCH_SEATS, MIN_BENCH_SEATS } from '../core/benches'
import { useStadiumStore } from '../store/useStadiumStore'
import ColorField from './ColorField'
import { formatInteger, formatMeters } from './format'
import SliderControl from './SliderControl'

const STYLES: { value: 'none' | BenchStyle; label: string; hint: string }[] = [
  { value: 'none', label: 'Nenhum', hint: 'Dois bancos na lateral oeste (o lado principal), um de cada lado da linha do meio.' },
  { value: 'pitch', label: 'Nível do campo', hint: 'Bancos sobre a faixa ao lado do gramado, com cobertura curva de acrílico transparente.' },
]

const SEAT_MODELS: { value: Benches['seatModel']; label: string }[] = [
  { value: 'shell', label: 'Concha esportiva' },
  { value: 'armchair', label: 'Poltrona' },
]

export default function BenchControls() {
  const benches = useStadiumStore((state) => state.spec.benches)
  const tiers = useStadiumStore((state) => state.spec.tiers)
  const field = useStadiumStore((state) => state.spec.field)
  const layout = useStadiumStore((state) => state.spec.layout)
  const primary = useStadiumStore((state) => state.spec.meta.colors.primary)
  const notice = useStadiumStore((state) => state.benchesNotice)
  const setStyle = useStadiumStore((state) => state.setBenchStyle)
  const setSeats = useStadiumStore((state) => state.setBenchSeats)
  const setSeatModel = useStadiumStore((state) => state.setBenchSeatModel)
  const setColor = useStadiumStore((state) => state.setBenchColor)
  const setDistance = useStadiumStore((state) => state.setBenchDistance)

  // Why they can not be turned on here (null = they can), and the distance limits.
  const blocked = useMemo(() => (benches ? null : benchesToTurnOn({ tiers, field, layout }).reason), [benches, tiers, field, layout])
  const limits = useMemo(() => (benches ? distanceLimits({ tiers, field }, benches.seats) : null), [benches, tiers, field])
  const style = benches?.style ?? 'none'

  return (
    <section className="panel-section">
      <h2 className="editor-panel__title">Bancos de reservas</h2>
      <div className="choice-rows">
        <label className="choice-rows__row">
          <span>Estilo</span>
          <select value={style} onChange={(event) => setStyle(event.target.value as 'none' | BenchStyle)}>
            {STYLES.map((option) => (
              <option key={option.value} value={option.value} disabled={option.value !== 'none' && blocked !== null}>
                {option.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <p className="slider-control__hint">{blocked ?? STYLES.find((option) => option.value === style)?.hint}</p>
      {notice && !benches && <p className="slider-control__hint">Os bancos foram retirados: {notice} Use "Desfazer" para trazê-los de volta.</p>}
      {benches && limits && (
        <>
          <SliderControl
            label="Assentos por banco"
            value={benches.seats}
            range={{ min: MIN_BENCH_SEATS, max: MAX_BENCH_SEATS, step: 1 }}
            format={formatInteger}
            onChange={setSeats}
          />
          <div className="choice-rows">
            <label className="choice-rows__row">
              <span>Cadeira</span>
              <select value={benches.seatModel} onChange={(event) => setSeatModel(event.target.value as Benches['seatModel'])}>
                {SEAT_MODELS.map((option) => (
                  <option key={option.value} value={option.value}>
                    {option.label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <ColorField label="Cor dos assentos" value={benches.color ?? primary} onChange={setColor}>
            {benches.color && (
              <button
                type="button"
                className="link-button"
                title="Voltar à cor primária do clube"
                onClick={(event) => {
                  // Inside a <label>: do not open the color picker.
                  event.preventDefault()
                  setColor(null)
                }}
              >
                usar padrão
              </button>
            )}
          </ColorField>
          <SliderControl
            label="Distância da linha do meio"
            value={benches.distance}
            range={{ min: limits.min, max: limits.max, step: 0.5 }}
            format={formatMeters}
            onChange={setDistance}
            hint="Da linha do meio até o começo da área técnica de cada banco (a linha tracejada)."
          />
        </>
      )}
    </section>
  )
}
