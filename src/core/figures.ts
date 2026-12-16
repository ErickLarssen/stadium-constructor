// Reference figures of the "Números do estádio" box and the operation around the stadium
// (moved out of feasibility.ts in phase 33, step 3, so core/perimeter.ts can use them without a
// circular import). Every number cites REFERENCIAS.md.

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
