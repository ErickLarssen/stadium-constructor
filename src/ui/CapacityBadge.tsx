// Shows the live stadium capacity, e.g. "15.800 lugares".
// It reads the spec from the store and recomputes only when the spec changes.

import { useMemo } from 'react'
import { computeCapacity } from '../core/capacity'
import { useStadiumStore } from '../store/useStadiumStore'

const numberFormat = new Intl.NumberFormat('pt-BR')

export default function CapacityBadge() {
  const spec = useStadiumStore((state) => state.spec)
  const capacity = useMemo(() => computeCapacity(spec), [spec])

  return (
    <div className="capacity-badge" aria-live="polite">
      <span className="capacity-badge__label">Capacidade</span>
      <span className="capacity-badge__value">{numberFormat.format(capacity)} lugares</span>
    </div>
  )
}
