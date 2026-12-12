// Why a point of the roof stopped (phase 30, step 2), in plain words. Used by the panel and the 3D view.

import { LONGEST_BUILT, lockedSpan, MAX_EDGE_SLOPE, type RoofLimit } from '../core/roofLimits'
import { ROOF_CLEARANCE } from '../core/roofGeometry'
import type { Roof } from '../core/spec'
import { formatMeters } from './format'

export function roofLimitText(reason: RoofLimit, structure: Roof['structure']): string {
  switch (reason) {
    case 'span':
      return `Limite do balanço: ${formatMeters(lockedSpan(structure))}. A maior cobertura real desse tipo tem ${LONGEST_BUILT[structure ?? 'none']} m.${structure === 'truss' ? '' : ' Com treliças, ela alcança mais longe.'}`
    case 'steep':
      return `Mais que isso, a borda passa de ${MAX_EDGE_SLOPE}° até o ponto vizinho. Mova o vizinho também.`
    case 'clearance':
      return `A cobertura precisa ficar ${formatMeters(ROOF_CLEARANCE)} acima da última fileira.`
    case 'center':
      return 'A borda já chegou ao meio do campo.'
    case 'shallow':
      return 'Mais para trás, quase não sobra cobertura.'
    case 'range':
      return 'Fim do alcance deste controle.'
    case 'already':
      return 'A cobertura já está fora do limite: arraste no outro sentido para consertar.'
  }
}

/** Color of the handles of each kind of point, in the 3D view and in the panel. */
export const ROOF_HANDLE_COLORS = { inner: '#ffd23f', outer: '#4cc9f0', height: '#ff8fab' } as const
