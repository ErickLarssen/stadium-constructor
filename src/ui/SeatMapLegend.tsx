// Legend of the seat map (phase 24), over the scene, while a map is on.
// View: classes from core/viewQuality.ts (REFERENCIAS.md §1, FIFA 2.3).
// Rain: classes from core/rainCover.ts (REFERENCIAS.md §5, FIFA 2.5).

import { FEASIBILITY } from '../core/feasibility'
import { RAIN_ANGLES, RAIN_CLASS_COLORS, RAIN_CLASS_NAMES, rainCover } from '../core/rainCover'
import { VIEW_C, VIEW_CLASS_COLORS, VIEW_CLASS_NAMES } from '../core/viewQuality'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'

interface LegendRow {
  color: string
  name: string
  rule: string
}

/** View classes, best first. */
const VIEW_ROWS: LegendRow[] = [
  { color: VIEW_CLASS_COLORS[3], name: VIEW_CLASS_NAMES[3], rule: `C ≥ ${VIEW_C.optimal} mm, até ${FEASIBILITY.optimalViewingDistance} m` },
  { color: VIEW_CLASS_COLORS[2], name: VIEW_CLASS_NAMES[2], rule: `C ≥ ${VIEW_C.preferred} mm, até ${FEASIBILITY.optimalViewingDistance} m` },
  { color: VIEW_CLASS_COLORS[1], name: VIEW_CLASS_NAMES[1], rule: `C ≥ ${VIEW_C.min} mm, até ${FEASIBILITY.maxViewingDistance} m` },
  { color: VIEW_CLASS_COLORS[0], name: VIEW_CLASS_NAMES[0], rule: `C < ${VIEW_C.min} mm ou além de ${FEASIBILITY.maxViewingDistance} m` },
]

/** Rain classes, best first. */
const RAIN_ROWS: LegendRow[] = [
  { color: RAIN_CLASS_COLORS[2], name: RAIN_CLASS_NAMES[2], rule: `mais de ${RAIN_ANGLES.good}° até a borda da cobertura` },
  { color: RAIN_CLASS_COLORS[1], name: RAIN_CLASS_NAMES[1], rule: `de ${RAIN_ANGLES.moderate}° a ${RAIN_ANGLES.good}°: depende do vento` },
  { color: RAIN_CLASS_COLORS[0], name: RAIN_CLASS_NAMES[0], rule: `menos de ${RAIN_ANGLES.moderate}°, ou sem cobertura` },
]

export default function SeatMapLegend() {
  const seatMap = useViewStore((state) => state.seatMap)
  const setSeatMap = useViewStore((state) => state.setSeatMap)
  // Only for the rain note: is a closed retractable roof covering everybody?
  const allCovered = useStadiumStore((state) => (seatMap === 'rain' ? rainCover(state.spec).allCovered : false))
  if (seatMap === 'off') return null
  const view = seatMap === 'view'
  const rows = view ? VIEW_ROWS : RAIN_ROWS
  return (
    <div className="seat-map-legend" role="region" aria-label={view ? 'Legenda do mapa da visão' : 'Legenda do mapa da chuva'}>
      <div className="seat-map-legend__top">
        <strong>{view ? 'Visão de cada cadeira' : 'Quem se molha'}</strong>
        <button type="button" className="seat-map-legend__close" onClick={() => setSeatMap('off')} aria-label="Desligar o mapa">
          ✕
        </button>
      </div>
      <ul className="seat-map-legend__list">
        {rows.map((row) => (
          <li key={row.name}>
            <span className="seat-map-legend__swatch" style={{ background: row.color }} aria-hidden="true" />
            <span className="seat-map-legend__name">{row.name}</span>
            <span className="seat-map-legend__rule">{row.rule}</span>
          </li>
        ))}
      </ul>
      <p className="seat-map-legend__note">
        {view
          ? 'Valor C: quanto a linha de visão passa acima dos olhos de quem está na frente. Distância até o canto mais longe do campo (FIFA 2.3).'
          : allCovered
            ? 'A cobertura retrátil está fechada: ninguém se molha.'
            : 'Ângulo entre a cadeira e a borda da frente da cobertura, medido a partir da vertical (FIFA 2.5).'}
      </p>
    </div>
  )
}
