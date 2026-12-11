// Shows the live stadium capacity, e.g. "15.800 lugares".
// It reads the spec from the store and recomputes only when the spec changes.

import { useMemo } from 'react'
import { computePlaces } from '../core/capacity'
import { useStadiumStore } from '../store/useStadiumStore'
import { formatInteger } from './format'

export default function CapacityBadge() {
  const spec = useStadiumStore((state) => state.spec)
  const places = useMemo(() => computePlaces(spec), [spec])
  const capacity = places.seats + places.standing

  return (
    <div className="capacity-badge" aria-live="polite">
      <span className="capacity-badge__label">Capacidade</span>
      <span className="capacity-badge__value">{formatInteger(capacity)} lugares</span>
      {places.standing > 0 && <span className="capacity-badge__label">{formatInteger(places.standing)} em pé</span>}
    </div>
  )
}
