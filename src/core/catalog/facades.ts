// All the facades of the catalogue (phase 29). f01 to f06 are the styles of phase 17
// (core/facadeStyles.ts) and stay there.

import { BASE_FACADES } from './facadesBase'
import { DRAWN_FACADES } from './facadesDrawn'
import { FOLDED_FACADES } from './facadesFolded'
import { PANEL_FACADES } from './facadesPanels'
import type { FacadeDesign } from './types'

export const FACADES: readonly FacadeDesign[] = [...BASE_FACADES, ...DRAWN_FACADES, ...PANEL_FACADES, ...FOLDED_FACADES]

const BY_ID = new Map(FACADES.map((design) => [design.id, design]))

export const facadeDesign = (id: string | undefined): FacadeDesign | undefined => (id === undefined ? undefined : BY_ID.get(id))

/** Whether the catalogue has this facade (for the validation of the stadium). */
export const isFacadeDesign = (id: string): boolean => BY_ID.has(id)
