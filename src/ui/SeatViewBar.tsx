// "Câmera sentada" (phase 24, step 4): the box over the scene while choosing a seat or sitting on one.
// Shows where the seat is and its view and rain (core/seatCamera.ts, same numbers as the seat maps),
// and the "Voltar à vista geral" button. Esc also goes back. Hidden in photo mode (App), so there Esc
// only leaves photo mode first.

import { useEffect, useMemo } from 'react'
import { RAIN_CLASS_COLORS, RAIN_CLASS_NAMES } from '../core/rainCover'
import { seatReport } from '../core/seatCamera'
import { VIEW_CLASS_COLORS, VIEW_CLASS_NAMES } from '../core/viewQuality'
import { useSeatViewStore } from '../store/useSeatViewStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { sectionName, tierName } from './labels'

export default function SeatViewBar() {
  const picking = useSeatViewStore((state) => state.picking)
  const seat = useSeatViewStore((state) => state.seat)
  const cancelPicking = useSeatViewStore((state) => state.cancelPicking)
  const standUp = useSeatViewStore((state) => state.standUp)
  const spec = useStadiumStore((state) => state.spec)
  const report = useMemo(() => (seat ? seatReport(spec, seat) : null), [spec, seat])

  useEffect(() => {
    if (!picking && !seat) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') useSeatViewStore.getState().standUp()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [picking, seat])

  if (picking && !seat) {
    return (
      <div className="seat-view" role="status">
        <p className="seat-view__title">Clique numa cadeira para ver o jogo dali</p>
        <button type="button" className="seat-view__button" onClick={cancelPicking}>
          Cancelar
        </button>
      </div>
    )
  }
  if (!seat || !report) return null

  const cText = Number.isFinite(report.cValue) ? `C ${Math.round(report.cValue)} mm` : 'ninguém na frente'
  const rainText = report.allCovered ? 'cobertura fechada' : `${Math.round(report.rainAngle)}°`
  return (
    <div className="seat-view" role="region" aria-label="Cadeira escolhida">
      <p className="seat-view__title">
        {tierName(report.tierLevel, report.tierCount)} · {sectionName(seat.placement)} · Fileira {seat.row + 1}
      </p>
      <dl className="seat-view__facts">
        <dt>Visão</dt>
        <dd>
          <span className="seat-view__dot" style={{ background: VIEW_CLASS_COLORS[report.view] }} aria-hidden="true" />
          {VIEW_CLASS_NAMES[report.view]}: {cText}, {Math.round(report.distance)} m
        </dd>
        <dt>Chuva</dt>
        <dd>
          <span className="seat-view__dot" style={{ background: RAIN_CLASS_COLORS[report.rain] }} aria-hidden="true" />
          {RAIN_CLASS_NAMES[report.rain]}: {rainText}
        </dd>
      </dl>
      <p className="seat-view__hint">Arraste para olhar em volta. Setas: trocar de cadeira (← → na fileira, ↑ ↓ de fileira).</p>
      <div className="seat-view__actions">
        <button type="button" className="seat-view__button" onClick={() => useSeatViewStore.getState().startPicking()}>
          Trocar de cadeira
        </button>
        <button type="button" className="seat-view__button seat-view__button--main" onClick={standUp}>
          Voltar à vista geral
        </button>
      </div>
    </div>
  )
}
