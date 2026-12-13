// Every roof the gallery shows (phase 30, step 5): the designs of the catalogue plus the styles of
// before (phase 12), which keep their own drawing code. Choosing one changes `spec.roof`. Pure functions.

import type { PlainRoofStyle, Roof } from '../spec'
import { hasCrown, ROOFS } from './roofs'
import type { RoofDesign } from './roofTypes'

/** A style of before, ready to use. */
interface RoofPreset {
  style: PlainRoofStyle
  /** Four of the choices are the flat slab with something else, so these say whether it is there. */
  structure?: Roof['structure'] | null
  retractable?: boolean
}

export type RoofEntry = Pick<RoofDesign, 'id' | 'name' | 'hint' | 'level' | 'theme' | 'pair'> & { preset?: RoofPreset }

const PRESETS: readonly RoofEntry[] = [
  { id: 'c01', name: 'Laje plana', hint: 'Laje de concreto, levemente inclinada para o campo.', level: 'simple', theme: 'masonry', pair: 'f02', preset: { style: 'flat', structure: null, retractable: false } },
  { id: 'c02', name: 'Metálica', hint: 'Chapa fina de aço, com a borda da frente dobrada (calha).', level: 'simple', theme: 'metal', pair: 'f03', preset: { style: 'metal' } },
  { id: 'c05', name: 'Treliça aparente', hint: 'Laje sobre vigas de aço em treliça, uma a cada 8 m.', level: 'simple', theme: 'metal', pair: 'f55', preset: { style: 'flat', structure: 'truss', retractable: false } },
  { id: 'c19', name: 'Membrana tensionada', hint: 'Lona esticada entre nervuras de aço, em ondas.', level: 'medium', theme: 'fabric', pair: 'f27', preset: { style: 'membrane' } },
  { id: 'c25', name: 'Mastros e cabos', hint: 'Mastros atrás das arquibancadas, com cabos que seguram a laje.', level: 'medium', theme: 'metal', pair: 'f54', preset: { style: 'flat', structure: 'masts', retractable: false } },
  { id: 'c35', name: 'Abóbada', hint: 'Cobertura curva, mais alta no meio.', level: 'medium', theme: 'masonry', pair: 'f50', preset: { style: 'arch' } },
  { id: 'c38', name: 'Teto retrátil em painéis', hint: 'Dois painéis deslizam e fecham o campo.', level: 'medium', theme: 'metal', pair: 'f03', preset: { style: 'flat', structure: null, retractable: true } },
]

export const ROOF_ENTRIES: readonly RoofEntry[] = [...PRESETS, ...ROOFS]
const BY_ID = new Map(ROOF_ENTRIES.map((entry) => [entry.id, entry]))
export const roofEntry = (id: string): RoofEntry | undefined => BY_ID.get(id)

const PLAIN_IDS = { metal: 'c02', membrane: 'c19', arch: 'c35' } as const

/** Which entry of the gallery a roof is. */
export function roofEntryId(roof: Pick<Roof, 'style' | 'design' | 'structure' | 'retractable'>): string {
  if (roof.style === 'catalog') return roof.design ?? 'c01'
  if (roof.style !== 'flat') return PLAIN_IDS[roof.style]
  return roof.retractable ? 'c38' : roof.structure === 'masts' ? 'c25' : roof.structure === 'truss' ? 'c05' : 'c01'
}

/** Whether some part of the stadium has a roof. */
export const hasAnyRoof = (roof: Pick<Roof, 'coverage' | 'sectionCoverage'>): boolean =>
  roof.coverage !== 'none' || Object.values(roof.sectionCoverage ?? {}).some((coverage) => coverage !== 'none')

const DEFAULT_COLOR = '#d9d9d9'
const MEMBRANE_COLOR = '#f4f4f1'

/** The roof after choosing an entry. A stadium without a roof gets one everywhere, or nothing would show. */
export function applyRoofEntry(before: Roof, id: string): Roof {
  const entry = BY_ID.get(id)
  if (!entry) return before
  // The colors of a design belong to it.
  const { design: _design, main: _main, accent: _accent, ...plain } = before
  const roof: Roof = plain
  if (!hasAnyRoof(before)) {
    roof.coverage = 'full'
    delete roof.sectionCoverage
  }
  if (!entry.preset) {
    const next: Roof = { ...roof, style: 'catalog', design: id }
    // Opaque or translucent is part of each design, and the panels are an entry of their own (c38): the
    // gallery gives what the picture shows. The checkbox of the panel adds them back.
    delete next.material
    delete next.retractable
    // The tall structure holds the roof by itself.
    if (hasCrown(next)) delete next.structure
    return next
  }
  const { style, structure, retractable } = entry.preset
  roof.style = style
  // The default grey becomes white fabric; a chosen color is kept.
  if (style === 'membrane' && roof.color === DEFAULT_COLOR) roof.color = MEMBRANE_COLOR
  if (structure === null) delete roof.structure
  else if (structure) roof.structure = structure
  if (retractable === false) delete roof.retractable
  else if (retractable && !roof.retractable) roof.retractable = { closed: true }
  return roof
}
