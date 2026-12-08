// Legend of the seat map (phase 24), over the scene, while the map is on.
// The classes and their numbers come from core/viewQuality.ts (REFERENCIAS.md §1, FIFA 2.3).

import { FEASIBILITY } from '../core/feasibility'
import { VIEW_C, VIEW_CLASS_COLORS, VIEW_CLASS_NAMES } from '../core/viewQuality'
import { useViewStore } from '../store/useViewStore'

/** What each class means, best first (same order as the legend). */
const VIEW_CLASS_RULES = [
  `C ≥ ${VIEW_C.optimal} mm, até ${FEASIBILITY.optimalViewingDistance} m`,
  `C ≥ ${VIEW_C.preferred} mm, até ${FEASIBILITY.optimalViewingDistance} m`,
  `C ≥ ${VIEW_C.min} mm, até ${FEASIBILITY.maxViewingDistance} m`,
  `C < ${VIEW_C.min} mm ou além de ${FEASIBILITY.maxViewingDistance} m`,
]

export default function SeatMapLegend() {
  const seatMap = useViewStore((state) => state.seatMap)
  const setSeatMap = useViewStore((state) => state.setSeatMap)
  if (seatMap !== 'view') return null
  return (
    <div className="seat-map-legend" role="region" aria-label="Legenda do mapa da visão">
      <div className="seat-map-legend__top">
        <strong>Visão de cada cadeira</strong>
        <button type="button" className="seat-map-legend__close" onClick={() => setSeatMap('off')} aria-label="Desligar o mapa">
          ✕
        </button>
      </div>
      <ul className="seat-map-legend__list">
        {[3, 2, 1, 0].map((cls, i) => (
          <li key={cls}>
            <span className="seat-map-legend__swatch" style={{ background: VIEW_CLASS_COLORS[cls] }} aria-hidden="true" />
            <span className="seat-map-legend__name">{VIEW_CLASS_NAMES[cls]}</span>
            <span className="seat-map-legend__rule">{VIEW_CLASS_RULES[i]}</span>
          </li>
        ))}
      </ul>
      <p className="seat-map-legend__note">
        Valor C: quanto a linha de visão passa acima dos olhos de quem está na frente. Distância até o canto mais longe do
        campo (FIFA 2.3).
      </p>
    </div>
  )
}
