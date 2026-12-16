// Reference figures of the "Números do estádio" box and the operation around the stadium
// (moved out of feasibility.ts in phase 33, step 3, so core/perimeter.ts can use them without a
// circular import). Every number cites REFERENCIAS.md.

import type { StadiumSpec } from './spec'

const EPSILON = 1e-6

/** UEFA category: 1 to 4, or 0 when the stadium reaches none. */
export type UefaCategory = 0 | 1 | 2 | 3 | 4

export const FIGURES = {
  /** REFERENCIAS.md §3 "Vazão máxima de saída": 66 pessoas/metro/min em degraus [Norma] (SGSA). */
  exitFlowOnSteps: 66,
  /** REFERENCIAS.md §3 "Vazão máxima de saída": 82 pessoas/metro/min em piso plano [Norma] (SGSA). Phase 33: the exit gates. */
  exitFlowLevel: 82,
  /** REFERENCIAS.md §3 "Portão acessível": mín. 1,0 m de largura [Norma] (FIFA 5.1). */
  accessibleGate: 1,
  /** REFERENCIAS.md §3 "Tempo de saída da arquibancada até o sistema de saída": 8 min [Norma] (SGSA). Shown as the reference. */
  exitReferenceMinutes: 8,
  /** REFERENCIAS.md §3 "Tempo de entrada (para calcular catracas)": 60 min [Norma] (FIFA 5.1). */
  entryMinutes: 60,
  /** REFERENCIAS.md §3 "Vazão de entrada por catraca": até 660 pessoas/hora [Norma] (SGSA, Green Guide). */
  turnstilePerHour: 660,
  /** REFERENCIAS.md §4 "Capacidade mínima sentada": 200 / 1.500 / 4.500 / 8.000 (categorias 1 a 4) [Norma] (UEFA). */
  uefaMinSeats: [200, 1500, 4500, 8000],
  /** REFERENCIAS.md §2 "Campo recomendado": 105 × 68 m (UEFA categorias 2 a 4) [Norma]. */
  uefaPitch: { length: 105, width: 68 },
  /** REFERENCIAS.md §2 "Campo aceito (categoria 1 UEFA)": 100–105 × 64–68 m [Norma]. */
  uefaPitchCategory1: { minLength: 100, maxLength: 105, minWidth: 64, maxWidth: 68 },
  /** REFERENCIAS.md §4 "Área de transmissão": 300 / 400 / 600 / 1.000 m² (categorias 1 a 4) [Norma] (UEFA art. 36). */
  tvCompound: [300, 400, 600, 1000],
  /** REFERENCIAS.md §4 "Vagas VIP": 20 / 50 / 100 / 150 (categorias 1 a 4) [Norma] (UEFA). */
  vipSpaces: [20, 50, 100, 150],
} as const

/**
 * Width of the exit gates in the outer fence (phase 33, step 2): everybody out in the 8 minutes of
 * REFERENCIAS.md §3 at 82 people per meter per minute on level ground (SGSA). Using the 8 minutes of the
 * stands for the gates too is the builder's reading: the gates must not be slower than the stands.
 */
export function exitGateWidthNeeded(capacity: number): number {
  return capacity / (FIGURES.exitFlowLevel * FIGURES.exitReferenceMinutes)
}

/** Turnstiles needed: capacity ÷ (660 people per hour × 1 hour of entry). */
export function turnstilesNeeded(capacity: number): number {
  if (capacity <= 0) return 0
  return Math.ceil(capacity / (FIGURES.turnstilePerHour * (FIGURES.entryMinutes / 60)))
}

/** Highest category the field size allows: 4 at 105 × 68, 1 inside 100–105 × 64–68, 0 otherwise. */
export function pitchCategoryLimit(field: Pick<StadiumSpec['field'], 'length' | 'width'>): UefaCategory {
  const near = (a: number, b: number) => Math.abs(a - b) < EPSILON
  if (near(field.length, FIGURES.uefaPitch.length) && near(field.width, FIGURES.uefaPitch.width)) return 4
  const c1 = FIGURES.uefaPitchCategory1
  const fits =
    field.length >= c1.minLength - EPSILON &&
    field.length <= c1.maxLength + EPSILON &&
    field.width >= c1.minWidth - EPSILON &&
    field.width <= c1.maxWidth + EPSILON
  return fits ? 1 : 0
}

/** Category the seats alone reach (the highest minimum the capacity passes). */
export function capacityCategory(capacity: number): UefaCategory {
  let category: UefaCategory = 0
  FIGURES.uefaMinSeats.forEach((min, i) => {
    if (capacity >= min) category = (i + 1) as UefaCategory
  })
  return category
}

/** The UEFA category of a stadium: what its seats reach, held down by its field. */
export function uefaCategory(field: Pick<StadiumSpec['field'], 'length' | 'width'>, capacity: number): UefaCategory {
  return Math.min(capacityCategory(capacity), pitchCategoryLimit(field)) as UefaCategory
}

/** What the TV compound and the VIP parking must have at this category (category 0 asks nothing: the category 1 figures). */
export function operationNeeds(category: UefaCategory): { tvArea: number; vipSpaces: number } {
  const i = Math.max(0, category - 1)
  return { tvArea: FIGURES.tvCompound[i], vipSpaces: FIGURES.vipSpaces[i] }
}
