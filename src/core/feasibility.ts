// Feasibility engine (phase 23): checks a stadium against real-world numbers.
// Pure functions: no React, no three.js.
//
// Three levels (decision of 2026-12-08, see docs/ARQUITETURA.md):
//   block   = physically impossible (reserved: today the editor controls already prevent it)
//   warning = outside a norm or a usual practice; the stadium still opens and can be edited
//   info    = useful to know, nothing wrong
// `norm` says whether the number comes from an official norm ([Norma] in docs/REFERENCIAS.md).
// Only those can be locked by the "Seguir normas" switch (step 3); [Secundária] numbers never lock.
//
// Messages are UI text (pt-BR) and never name the tier or section: the panel adds that from `target`.

import { computeCapacity, computePlaces } from './capacity'
import { hasFrontRing, narrowestRing, type RingArea, ringAreaCValues, withFrontRing } from './frontRing'
import { STANDING_DENSITY } from './seating'
import { AISLE_WIDTH } from './constants'
import { isSectionBuilt, legLength, resolvePlanLayout, sectionPlan } from './sectionPlan'
import { legPointAt } from './rowLayout'
import type { SectionPlacement, StadiumSpec, Tier } from './spec'
import { applyTransform, sectionTransform } from './standGeometry'
import { type RakeTier, resolveTiers, rowRise, type ResolvedTier, tierAt, tierBackEdge, tierVersions } from './tierLayout'
import { freePlanProblems } from './freePlan'
import { checkSite } from './site'
import { BRIDGE_WIDTH, footbridges } from './sunkenSite'
import { capacityCategory, exitGateWidthNeeded, FIGURES, operationNeeds, pitchCategoryLimit, turnstilesNeeded, uefaCategory, type UefaCategory } from './figures'
import { perimeter } from './perimeter'
import { transport } from './transport'
import { buildRoofCrown, roofDiameter } from './catalog/roofCrown'
import type { RoofSystem } from './catalog/roofTypes'
import { LONGEST_BUILT, lockedSpan, MAX_EDGE_SLOPE, roofExtremes, roofMeasure, roofPointsOf, roofSystem } from './roofLimits'
import { type Range, stepAngleDegrees, TIER_LIMITS } from './tierLimits'

export type FeasibilityLevel = 'block' | 'warning' | 'info'

/** Which part of the stadium a result is about (for the panel to highlight it). No target = the field. */
export interface FeasibilityTarget {
  tierId: string
  placement?: SectionPlacement
}

export interface FeasibilityResult {
  /** Fixed name of the rule, e.g. "step-depth". */
  id: string
  level: FeasibilityLevel
  /** Text shown in the panel (pt-BR). */
  message: string
  /** Where the number comes from, e.g. "FIFA 5.2". */
  source: string
  /** True when the number is an official norm ([Norma]); false for [Secundária]. */
  norm: boolean
  /** How far beyond the limit, in the rule unit (degrees, meters, seats). Used to tell "worse" from "same". */
  excess: number
  target?: FeasibilityTarget
}

/** Every number the rules use. Each one cites its line in docs/REFERENCIAS.md. */
export const FEASIBILITY = {
  /** REFERENCIAS.md §1 "Inclinação máxima da arquibancada": ~34° [Secundária] (Archgyan; BMO Stadium). */
  maxSlopeDegrees: 34,
  /** REFERENCIAS.md §1 "Inclinação máxima de setor em pé": 25° [Norma] (SGSA). */
  maxStandingSlopeDegrees: 25,
  /** REFERENCIAS.md §1 "Profundidade do degrau (público geral)": mín. 0,80 m [Norma] (FIFA 5.2). */
  minRowDepth: 0.8,
  /** REFERENCIAS.md §1 "Cadeiras entre dois corredores": até ~28 [Norma] (FIFA 5.2). */
  maxSeatsBetweenAisles: 28,
  /** REFERENCIAS.md §1 "Distância de visão": ótima até 150 m do canto oposto [Norma] (FIFA 2.3). */
  optimalViewingDistance: 150,
  /** REFERENCIAS.md §1 "Distância de visão": máxima 190 m [Norma] (FIFA 2.3). */
  maxViewingDistance: 190,
  /** REFERENCIAS.md §1 "Faixa plana ao redor do campo": mín. 2 m [Norma] (FIFA 2.3 / 5.3). */
  minRunoff: 2,
  /** REFERENCIAS.md §1 "Valor C": mín. 60 mm [Norma] (FIFA 2.3). */
  minCValue: 60,
} as const

/** Tolerance for comparing meters and degrees (0.8 stored as 0.8000000001 must not warn). */
const EPSILON = 1e-6

const LEVEL_ORDER: Record<FeasibilityLevel, number> = { block: 0, warning: 1, info: 2 }

/** "0,75" — pt-BR number with up to `digits` decimals. */
function formatNumber(value: number, digits = 2): string {
  return value.toLocaleString('pt-BR', { maximumFractionDigits: digits })
}

/**
 * The tallest step of a tier, looking at every row (same rule as rowRise: the last one in a progressive
 * rake, any of them in a C value rake). The tier must be resolved (a C value rake depends on where it is).
 */
export function steepestRiser(tier: RakeTier): number {
  if (tier.rows < 2) return tier.riserHeight
  let tallest = 0
  for (let row = 1; row < tier.rows; row++) tallest = Math.max(tallest, rowRise(tier, row) - rowRise(tier, row - 1))
  return tallest
}

/** Slope: the steepest step of each tier, up to ~34°. Pass resolved tiers (resolveTiers). */
export function checkSlope(tiers: readonly (RakeTier & Pick<Tier, 'id'> & Pick<ResolvedTier, 'at'>)[]): FeasibilityResult[] {
  return tiers.flatMap((tier) => {
    // Phase 26: a side with its own rake can be the steepest; then the target is that side.
    let angle = stepAngleDegrees(steepestRiser(tier), tier.rowDepth)
    let placement: SectionPlacement | undefined
    for (const [key, own] of Object.entries(tier.at ?? {})) {
      const ownAngle = stepAngleDegrees(steepestRiser(own), own.rowDepth)
      if (ownAngle > angle + EPSILON) {
        angle = ownAngle
        placement = { kind: 'side', side: key as 'north' | 'south' | 'east' | 'west' }
      }
    }
    if (angle <= FEASIBILITY.maxSlopeDegrees + EPSILON) return []
    return [
      {
        id: 'slope',
        level: 'warning' as const,
        message: `Inclinação de ${formatNumber(angle, 0)}° no degrau mais íngreme: acima de ~${FEASIBILITY.maxSlopeDegrees}°, o mais íngreme que se costuma construir.`,
        source: 'Archgyan; BMO Stadium',
        norm: false,
        excess: angle - FEASIBILITY.maxSlopeDegrees,
        target: placement ? { tierId: tier.id, placement } : { tierId: tier.id },
      },
    ]
  })
}

/**
 * Standing sectors (phase 27, step 4): steps no steeper than 25° (a warning per sector), and one
 * line saying how the standing places are counted.
 */
export function checkStanding(spec: StadiumSpec): FeasibilityResult[] {
  const layout = resolvePlanLayout(spec)
  const results: FeasibilityResult[] = []
  for (const tier of resolveTiers(spec.tiers)) {
    for (const section of tier.sections) {
      if (section.seating !== 'standing' || !isSectionBuilt(section, layout)) continue
      const own = tierAt(tier, section.placement)
      const angle = stepAngleDegrees(steepestRiser(own), own.rowDepth)
      if (angle <= FEASIBILITY.maxStandingSlopeDegrees + EPSILON) continue
      results.push({
        id: 'standing-slope',
        level: 'warning',
        message: `Setor em pé com degraus de ${formatNumber(angle, 0)}°: acima de ${FEASIBILITY.maxStandingSlopeDegrees}°, o máximo para quem fica em pé.`,
        source: 'SGSA',
        norm: true,
        excess: angle - FEASIBILITY.maxStandingSlopeDegrees,
        target: { tierId: tier.id, placement: section.placement },
      })
    }
  }
  const standing = computePlaces(spec).standing
  if (standing > 0) {
    results.push({
      id: 'standing-count',
      level: 'info',
      message: `${standing.toLocaleString('pt-BR')} lugares em pé, contados com até ${formatNumber(STANDING_DENSITY, 1)} pessoas por m² de degrau. A FIFA aceita setores em pé desde que projetados para ser seguros.`,
      source: 'Green Guide 2.9; FIFA 5.2',
      norm: true,
      excess: 0,
    })
  }
  return results
}

/**
 * Free plan (phase 28): blocks when the base curve enters the field, does not go round the field
 * once, or bends inward more tightly than the stadium is deep (the back rows would cross).
 */
export function checkFreePlan(spec: StadiumSpec): FeasibilityResult[] {
  if (spec.layout.shape !== 'free') return []
  const curve = resolvePlanLayout(spec).free
  if (!curve) return []
  const block = (id: string, message: string): FeasibilityResult => ({ id, level: 'block', message, source: 'Geometria', norm: false, excess: 1 })
  return freePlanProblems(curve, spec.field, freePlanDepth(spec)).map((problem) => {
    if (problem.kind === 'field') {
      return block('free-field', `A curva da planta livre entra no campo perto de (${formatNumber(problem.at[0], 0)} m, ${formatNumber(problem.at[1], 0)} m): afaste os pontos do campo.`)
    }
    if (problem.kind === 'loop') return block('free-loop', 'A curva da planta livre volta para trás em algum trecho: ela precisa dar uma volta só em torno do campo.')
    return block(
      'free-bend',
      `A curva dobra para dentro com raio de ${formatNumber(problem.radius, 0)} m perto de (${formatNumber(problem.at[0], 0)} m, ${formatNumber(problem.at[1], 0)} m), menos que o fundo do estádio (${formatNumber(problem.depth, 0)} m): as fileiras de trás se cruzariam. Abra a curva ou diminua a arquibancada.`,
    )
  })
}

/** The structure of the roof in the messages, and what reaches farther than it. */
const ROOF_SYSTEMS: Record<RoofSystem, { name: string; farther: string }> = {
  none: { name: 'sem estrutura aparente', farther: ' Treliças alcançam mais longe.' },
  truss: { name: 'em treliça', farther: '' },
  masts: { name: 'com mastros e cabos', farther: ' Treliças alcançam mais longe.' },
  iris: { name: 'em pétalas', farther: ' Treliças alcançam mais longe.' },
  wheel: { name: 'em roda de cabos', farther: '' },
  arch: { name: 'presa em arco', farther: '' },
}

/**
 * Roof (phase 30, step 2): how far it reaches from the back wall against the longest real one of its
 * structure, and how steep its front edge is (numbers in core/roofLimits.ts).
 */
export function checkRoofShape(spec: StadiumSpec): FeasibilityResult[] {
  const measure = roofMeasure(spec)
  if (!measure) return []
  const { span: reach, slope } = roofExtremes(measure, roofPointsOf(spec))
  const results: FeasibilityResult[] = []
  const system = roofSystem(spec.roof)
  const record = LONGEST_BUILT[system]
  const lock = lockedSpan(system)
  // A wheel and an arch are measured whole (roofLimits.ts).
  const span = system === 'wheel' ? roofDiameter(spec) : system === 'arch' ? (buildRoofCrown(spec)?.span ?? 0) : reach
  const measured = system === 'wheel' ? 'de diâmetro' : system === 'arch' ? 'de vão' : 'em balanço'
  if (span > record + EPSILON) {
    const { name, farther } = ROOF_SYSTEMS[system]
    const blocked = span > lock + EPSILON
    results.push({
      id: 'roof-span',
      level: blocked ? 'block' : 'warning',
      message: `Cobertura ${name} com ${formatNumber(span, 0)} m ${measured}: ${blocked ? `passa do limite de ${formatNumber(lock, 0)} m do editor` : 'nunca foi construída uma assim'}. A maior real tem ${record} m.${farther}`,
      source: 'Maiores coberturas reais (REFERENCIAS.md §5)',
      norm: false,
      excess: span - record,
    })
  }
  if (slope > MAX_EDGE_SLOPE + EPSILON) {
    results.push({
      id: 'roof-slope',
      level: 'warning',
      message: `A borda da cobertura sobe com ${formatNumber(slope, 0)}° em algum trecho: acima de ${MAX_EDGE_SLOPE}°. Aproxime as alturas dos pontos vizinhos.`,
      source: 'Escolha do projeto',
      norm: false,
      excess: slope - MAX_EDGE_SLOPE,
    })
  }
  return results
}

/** How far out the stands reach from the base curve (the farthest back edge of any tier): the free plan limit. */
export function freePlanDepth(spec: Pick<StadiumSpec, 'tiers'>): number {
  return Math.max(0, ...resolveTiers(spec.tiers).flatMap((tier) => tierVersions(tier).map((own) => tierBackEdge(own))))
}

/** Step depth: at least 0.80 m per row. */
export function checkRowDepth(tiers: readonly Tier[]): FeasibilityResult[] {
  return tiers.flatMap((tier) => {
    if (tier.rowDepth >= FEASIBILITY.minRowDepth - EPSILON) return []
    return [
      {
        id: 'row-depth',
        level: 'warning' as const,
        message: `Degrau com ${formatNumber(tier.rowDepth)} m de profundidade: a norma pede no mínimo ${formatNumber(FEASIBILITY.minRowDepth)} m.`,
        source: 'FIFA 5.2',
        norm: true,
        excess: FEASIBILITY.minRowDepth - tier.rowDepth,
        target: { tierId: tier.id },
      },
    ]
  })
}

/** Seats between two aisles: up to ~28. */
export function checkAisles(tiers: readonly Tier[]): FeasibilityResult[] {
  return tiers.flatMap((tier) => {
    if (tier.aisleEvery <= FEASIBILITY.maxSeatsBetweenAisles) return []
    return [
      {
        id: 'aisles',
        level: 'warning' as const,
        message: `${tier.aisleEvery} cadeiras entre dois corredores: a norma pede no máximo ~${FEASIBILITY.maxSeatsBetweenAisles}.`,
        source: 'FIFA 5.2',
        norm: true,
        excess: tier.aisleEvery - FEASIBILITY.maxSeatsBetweenAisles,
        target: { tierId: tier.id },
      },
    ]
  })
}

/** Points sampled along each seat leg of the last row (enough to find the farthest end of a straight or curved row). */
const LEG_SAMPLES = 8

/**
 * Farthest seat of a (resolved) tier from the far corner of the field, in meters, and the section
 * where it is. Estimate: points along the middle of the LAST row, at the height of its step,
 * against the 4 field corners (the farthest one is the opposite corner). Null if no section is built.
 */
export function farthestSeat(
  tier: ResolvedTier,
  spec: Pick<StadiumSpec, 'field' | 'layout' | 'tiers'>,
): { distance: number; placement: SectionPlacement } | null {
  const layout = resolvePlanLayout(spec)
  const halfLength = spec.field.length / 2
  const halfWidth = spec.field.width / 2
  let best: { distance: number; placement: SectionPlacement } | null = null
  for (const section of tier.sections) {
    if (!isSectionBuilt(section, layout)) continue
    // Phase 26: the last row of the tier as it is at this section.
    const here = tierAt(tier, section.placement)
    const lastRow = here.rows - 1
    const d = here.setback + (lastRow + 0.5) * here.rowDepth
    const y = here.baseHeight + rowRise(here, lastRow)
    const transform = sectionTransform(section.placement, spec.field)
    for (const leg of sectionPlan(section.placement, layout, spec.field).seatLegs(d)) {
      const length = legLength(leg)
      for (let k = 0; k <= LEG_SAMPLES; k++) {
        const local = legPointAt(leg, (length * k) / LEG_SAMPLES)
        const [x, , z] = applyTransform(transform, [local.x, 0, local.z])
        // Farthest field corner: on the other side of the center along both axes.
        const distance = Math.hypot(Math.abs(x) + halfLength, y, Math.abs(z) + halfWidth)
        if (!best || distance > best.distance) best = { distance, placement: section.placement }
      }
    }
  }
  return best
}

/** Viewing distance: optimal up to 150 m, at most 190 m from the far corner of the field. */
export function checkViewingDistance(spec: Pick<StadiumSpec, 'field' | 'layout' | 'tiers'>): FeasibilityResult[] {
  return resolveTiers(spec.tiers).flatMap((tier) => {
    const far = farthestSeat(tier, spec)
    if (!far || far.distance <= FEASIBILITY.optimalViewingDistance) return []
    const tooFar = far.distance > FEASIBILITY.maxViewingDistance
    const meters = formatNumber(Math.round(far.distance), 0)
    return [
      {
        id: 'viewing-distance',
        level: tooFar ? ('warning' as const) : ('info' as const),
        message: tooFar
          ? `Cadeira mais distante a ${meters} m do canto oposto do campo: a norma aceita no máximo ${FEASIBILITY.maxViewingDistance} m.`
          : `Cadeira mais distante a ${meters} m do canto oposto do campo: a visão ótima vai até ${FEASIBILITY.optimalViewingDistance} m (o máximo é ${FEASIBILITY.maxViewingDistance} m).`,
        source: 'FIFA 2.3',
        norm: true,
        excess: far.distance - (tooFar ? FEASIBILITY.maxViewingDistance : FEASIBILITY.optimalViewingDistance),
        target: { tierId: tier.id, placement: far.placement },
      },
    ]
  })
}

/** Flat strip around the field: at least 2 m. */
export function checkRunoff(field: StadiumSpec['field']): FeasibilityResult[] {
  if (field.runoff >= FEASIBILITY.minRunoff - EPSILON) return []
  return [
    {
      id: 'runoff',
      level: 'warning',
      message: `Faixa ao redor do campo com ${formatNumber(field.runoff)} m: a norma pede no mínimo ${formatNumber(FEASIBILITY.minRunoff)} m.`,
      source: 'FIFA 2.3 / 5.3',
      norm: true,
      excess: FEASIBILITY.minRunoff - field.runoff,
    },
  ]
}

/** Every rule, most serious first (block, then warning, then info; same level keeps rule order). */
/**
 * Phase 33, step 6: with a lake around a sunken stadium, the public leaves only by the footbridges
 * (BRIDGE_WIDTH each). Together they must be as wide as the exit gates would be: everybody out in
 * 8 minutes at 82 people per meter per minute on level ground (REFERENCIAS.md §3, SGSA). The bridge
 * width is not a choice in the panel, so this warns without locking "Seguir normas".
 */
export function checkFootbridges(spec: StadiumSpec): FeasibilityResult[] {
  if (spec.site?.sunken?.fill !== 'lake') return []
  const bridges = footbridges(spec).length
  const needed = exitGateWidthNeeded(computeCapacity(spec))
  const width = bridges * BRIDGE_WIDTH
  if (width + EPSILON >= needed) return []
  const minutes = needed > 0 && width > 0 ? (FIGURES.exitReferenceMinutes * needed) / width : null
  return [
    {
      id: 'site-footbridges',
      level: 'warning',
      message: `As passarelas do lago são estreitas para a saída: ${bridges === 0 ? 'não há nenhuma' : `${bridges} de ${BRIDGE_WIDTH} m somam ${width} m`}, e o público precisa de ${Math.ceil(needed).toLocaleString('pt-BR')} m para sair em ${FIGURES.exitReferenceMinutes} minutos${minutes ? ` (assim leva cerca de ${Math.ceil(minutes)} minutos)` : ''}. Reduza a capacidade ou troque o lago por aterro.`,
      source: 'SGSA (vazão de saída)',
      norm: false,
      excess: needed - width,
    },
  ]
}

/** Phase 33: what the fence and the turnstiles drawn around the stadium follow (only when on). */
export function checkOperation(spec: StadiumSpec): FeasibilityResult[] {
  const results: FeasibilityResult[] = []
  if (spec.operation?.turnstiles) {
    const count = turnstilesNeeded(computeCapacity(spec))
    const banks = spec.site?.sunken?.fill === 'lake' ? footbridges(spec).length : 8
    results.push({
      id: 'operation-turnstiles',
      level: 'info',
      message: `${count.toLocaleString('pt-BR')} catracas em ${banks} blocos: cada uma passa até ${FIGURES.turnstilePerHour} pessoas por hora, e todos entram em ${FIGURES.entryMinutes} minutos. Elas não servem de saída.`,
      source: 'SGSA (Green Guide) e FIFA 5.1',
      excess: 0,
      norm: true,
    })
  }
  if (spec.operation?.fence) {
    const lake = spec.site?.sunken?.fill === 'lake'
    results.push({
      id: 'operation-fence',
      level: 'info',
      message: lake
        ? 'Com o lago em volta, a água já fecha o perímetro externo: a grade não é desenhada.'
        : `A grade do perímetro externo tem 2,5 m de altura. Ela abre portões de entrada em frente às catracas e 8 portões só de saída, que somam ${Math.ceil(exitGateWidthNeeded(computeCapacity(spec))).toLocaleString('pt-BR')} m: todos saem em ${FIGURES.exitReferenceMinutes} minutos, a ${FIGURES.exitFlowLevel} pessoas por metro por minuto.`,
      source: 'FIFA 5.1 e SGSA',
      excess: 0,
      norm: true,
    })
  }
  if (spec.operation?.teamBuses) {
    const team = perimeter(spec, computeCapacity(spec)).team
    const missing = team && 'missing' in team ? team.missing : null
    results.push({
      id: 'operation-team',
      level: missing ? 'warning' : 'info',
      message: !missing
        ? 'Os ônibus dos times param do lado oeste, junto à arquibancada principal, onde ficam os vestiários; entre eles e o estádio fica a zona mista, onde a imprensa entrevista os jogadores. Duas vagas para ônibus de até 14 m.'
        : missing === 'sunken'
          ? 'Os ônibus dos times não têm onde parar: com lago ou colina em volta do estádio rebaixado, não há chão plano junto à parede.'
          : missing === 'wall'
            ? 'Os ônibus dos times não têm onde parar: falta a arquibancada do lado oeste, onde ficam os vestiários.'
            : 'Os ônibus dos times não cabem do lado oeste: falta espaço entre o estádio, as catracas e a grade.',
      source: 'FIFA 6.1 e CONTRAN 882/2021',
      norm: false,
      excess: missing ? 1 : 0,
    })
  }
  if (spec.operation?.tvAndVip) {
    const capacity = computeCapacity(spec)
    const category = uefaCategory(spec.field, capacity)
    const needs = operationNeeds(category)
    const { tv, vip } = perimeter(spec, capacity)
    const level = category === 0 ? 'da categoria 1 (o estádio não chega a nenhuma)' : `da categoria ${category}`
    const tvMissing = tv && 'missing' in tv ? tv.missing : null
    results.push({
      id: 'operation-tv',
      level: tvMissing ? 'warning' : 'info',
      message: tvMissing
        ? `O pátio dos caminhões de TV (${needs.tvArea.toLocaleString('pt-BR')} m², ${level}) não cabe junto à arquibancada principal: ${tvMissing === 'sunken' ? 'com lago ou colina em volta do estádio rebaixado não há chão plano junto à parede' : tvMissing === 'wall' ? 'falta a arquibancada do lado oeste' : 'falta espaço entre o estádio, as catracas, os ônibus e a grade'}.`
        : `Pátio dos caminhões de TV de ${needs.tvArea.toLocaleString('pt-BR')} m², o mínimo ${level}, junto à arquibancada principal.`,
      source: 'UEFA, art. 36',
      // Not a lock for "Seguir normas": it depends on the category, which grows with the seats.
      norm: false,
      excess: tvMissing ? needs.tvArea : 0,
    })
    const drawn = vip && 'stalls' in vip ? vip.stalls.length : 0
    const short = needs.vipSpaces - drawn
    results.push({
      id: 'operation-vip',
      level: short > 0 ? 'warning' : 'info',
      message:
        short > 0
          ? `Faltam ${short.toLocaleString('pt-BR')} das ${needs.vipSpaces} vagas VIP ${level}: ${vip && 'missing' in vip ? 'com lago ou colina em volta do estádio rebaixado não há chão plano' : 'não cabem dentro da grade sem cruzar os caminhos do público até os portões'}.`
          : `${needs.vipSpaces} vagas VIP, o mínimo ${level}, dentro da grade e fora dos caminhos do público.`,
      source: 'UEFA',
      // Not a lock for "Seguir normas": it depends on the category, which grows with the seats.
      norm: false,
      excess: Math.max(0, short),
    })
  }
  const moving = transport(spec)
  if (moving) {
    results.push({
      id: 'operation-transport',
      level: 'info',
      message: moving.stop
        ? 'Ponto de ônibus e entrada do metrô do lado da arquibancada principal, fora da grade. O ponto tem 1,2 m de abrigo e 1,2 m de embarque na calçada, e a parada pintada na rua tem 2,7 m de largura.'
        : 'Entrada do metrô do lado da arquibancada principal, fora da grade. Não há ponto de ônibus: ligue uma rua no lote ou as ruas do entorno.',
      source: 'WRI Brasil e CET-SP',
      norm: false,
      excess: 0,
    })
  }
  return results
}

/**
 * The remodeled lower ring (phase 35, redone in phase 42): one line with what it is and what it adds
 * over the oval with the track; the C value of each area (along the touchlines, behind the goals, in the
 * corners: the ring is built to reach it, but a check says so if not); and the steepest step where the
 * rows are least deep (checkSlope only sees the tier's own depth, the one behind the goals).
 */
export function checkFrontRing(spec: StadiumSpec): FeasibilityResult[] {
  const lower = spec.tiers.find((tier) => tier.level === 0)
  const areas = ringAreaCValues(spec)
  if (!hasFrontRing(spec) || !lower || !areas) return []
  const added = computeCapacity(spec) - computeCapacity(withFrontRing(spec, false))
  const side = formatNumber(spec.layout.frontRing?.sideSetback ?? lower.setback)
  const end = formatNumber(lower.setback)
  const more = added > 0 ? `, ${added.toLocaleString('pt-BR')} lugares a mais que com a pista` : ''
  const lift = spec.layout.frontRing?.lift ?? 0
  const lowered = lift > 0 ? `, e o gramado ${formatNumber(lift)} m mais baixo` : ''
  const results: FeasibilityResult[] = [
    {
      id: 'front-ring',
      level: 'info',
      message: `Sem pista: o anel inferior foi remodelado, com ${lower.rows} fileiras da frente (a ${side} m das laterais e a ${end} m dos gols, no formato do campo) até o fundo do oval${more}${lowered}.`,
      source: 'Reforma real (REFERENCIAS §6)',
      norm: false,
      excess: 0,
      target: { tierId: lower.id },
    },
  ]
  const names: Record<RingArea, string> = { side: 'nas laterais', end: 'atrás dos gols', corner: 'nos cantos' }
  const worst = (Object.keys(areas) as RingArea[])
    .map((area) => ({ area, cValue: Math.min(...areas[area]) }))
    .reduce((a, b) => (b.cValue < a.cValue ? b : a))
  if (worst.cValue < FEASIBILITY.minCValue - EPSILON) {
    results.push({
      id: 'front-ring-c-value',
      level: 'warning',
      message: `No anel inferior remodelado, o valor C chega a ${formatNumber(worst.cValue, 0)} mm ${names[worst.area]}: a norma pede pelo menos ${FEASIBILITY.minCValue} mm. Afaste a 1ª fileira do campo.`,
      source: 'FIFA 2.3',
      norm: true,
      excess: FEASIBILITY.minCValue - worst.cValue,
      target: { tierId: lower.id },
    })
  }
  const angle = stepAngleDegrees(steepestRiser(lower), narrowestRing(spec) / lower.rows)
  if (angle > FEASIBILITY.maxSlopeDegrees + EPSILON) {
    results.push({
      id: 'front-ring-slope',
      level: 'warning',
      message: `Inclinação de ${formatNumber(angle, 0)}° no degrau mais íngreme do anel inferior, onde as fileiras são mais rasas: acima de ~${FEASIBILITY.maxSlopeDegrees}°, o mais íngreme que se costuma construir.`,
      source: 'Archgyan; BMO Stadium',
      norm: false,
      excess: angle - FEASIBILITY.maxSlopeDegrees,
      target: { tierId: lower.id },
    })
  }
  return results
}

export function checkFeasibility(spec: StadiumSpec): FeasibilityResult[] {
  const results = [
    ...checkSlope(resolveTiers(spec.tiers)),
    ...checkRowDepth(spec.tiers),
    ...checkAisles(spec.tiers),
    ...checkViewingDistance(spec),
    ...checkRunoff(spec.field),
    ...checkStanding(spec),
    ...checkFreePlan(spec),
    ...checkRoofShape(spec),
    ...checkSite(spec),
    ...checkOperation(spec),
    ...checkFootbridges(spec),
    ...checkFrontRing(spec),
  ]
  return results.sort((a, b) => LEVEL_ORDER[a.level] - LEVEL_ORDER[b.level])
}

/** Color of the traffic light: red if anything blocks, yellow if there is a warning, green otherwise (info is fine). */
export type FeasibilityLight = 'green' | 'yellow' | 'red'

export function feasibilityLight(results: readonly Pick<FeasibilityResult, 'level'>[]): FeasibilityLight {
  if (results.some((r) => r.level === 'block')) return 'red'
  if (results.some((r) => r.level === 'warning')) return 'yellow'
  return 'green'
}

/** A text that names one result (rule + where), stable while the stadium is edited. Used to remember the highlighted one. */
export function feasibilityKey(result: Pick<FeasibilityResult, 'id' | 'target'>): string {
  const placement = result.target?.placement
  const where = placement ? (placement.kind === 'side' ? placement.side : placement.corner) : ''
  return `${result.id}|${result.target?.tierId ?? ''}|${where}`
}

/**
 * The norm warnings that a change would CREATE or make WORSE (phase 23, step 3: "Seguir normas").
 * Only official norms ([Norma]) at warning level count: secondary numbers and information never lock.
 * A warning that was already there and did not grow is allowed, so an old stadium can still be edited.
 */
export function normBreaks(before: readonly FeasibilityResult[], after: readonly FeasibilityResult[]): FeasibilityResult[] {
  const locks = (r: FeasibilityResult) => r.norm && r.level === 'warning'
  const previous = new Map(before.filter(locks).map((r) => [feasibilityKey(r), r.excess]))
  return after.filter((r) => {
    if (!locks(r)) return false
    const was = previous.get(feasibilityKey(r))
    return was === undefined || r.excess > was + EPSILON
  })
}

/**
 * "Profundidade do degrau" slider with "Seguir normas" on: at least 0.80 m (FEASIBILITY.minRowDepth,
 * REFERENCIAS.md §1, FIFA 5.2). A stadium already below it keeps its value as the minimum (old stadiums
 * still open and the slider does not jump), so it can only get better.
 */
export function rowDepthRange(current: number, followNorms: boolean): Range {
  if (!followNorms) return TIER_LIMITS.rowDepth
  return { ...TIER_LIMITS.rowDepth, min: Math.max(TIER_LIMITS.rowDepth.min, Math.min(FEASIBILITY.minRowDepth, current)) }
}

/**
 * "Corredor a cada" slider with "Seguir normas" on: at most 28 seats (FEASIBILITY.maxSeatsBetweenAisles,
 * REFERENCIAS.md §1, FIFA 5.2). A stadium already above it keeps its value as the maximum.
 */
export function aisleEveryRange(current: number, followNorms: boolean): Range {
  if (!followNorms) return TIER_LIMITS.aisleEvery
  return {
    ...TIER_LIMITS.aisleEvery,
    max: Math.min(TIER_LIMITS.aisleEvery.max, Math.max(FEASIBILITY.maxSeatsBetweenAisles, current)),
  }
}

// ---------------------------------------------------------------------------------------------
// "Números do estádio" (phase 23, step 4): figures shown in the panel, never warnings.
// FIGURES, turnstilesNeeded and exitGateWidthNeeded live in figures.ts (re-exported here).
export { capacityCategory, exitGateWidthNeeded, FIGURES, pitchCategoryLimit, turnstilesNeeded, type UefaCategory } from './figures'



export interface StadiumFigures {
  /** Estimated minutes to leave the stands, for the slowest tier (null = no stands). */
  exitMinutes: number | null
  /** The slowest tier. */
  exitTierId: string | null
  /** Turnstiles needed to let everybody in within the entry time. */
  turnstiles: number
  uefaCategory: UefaCategory
  /** True when the capacity would allow a higher category, but the field size does not. */
  categoryLimitedByField: boolean
}

/**
 * Estimated minutes to leave one tier by its aisles: everybody walks to the nearest aisle, so each
 * aisle takes `aisleEvery` people per row (half a block from each side), from every row it serves.
 * With vomitories (in the middle of the tier) people go up or down to them, so an aisle serves half
 * the rows. Flow: aisle width (AISLE_WIDTH, as drawn) × 66 people per meter per minute on steps.
 * A simple estimate: stairs, concourses and gates are not modeled.
 */
export function tierExitMinutes(tier: Pick<Tier, 'rows' | 'aisleEvery' | 'vomitories'>): number {
  const rowsServed = tier.vomitories ? Math.ceil(tier.rows / 2) : tier.rows
  return (tier.aisleEvery * rowsServed) / (AISLE_WIDTH * FIGURES.exitFlowOnSteps)
}


/** The figures of the "Números do estádio" box. */
export function stadiumFigures(spec: StadiumSpec, capacity: number = computeCapacity(spec)): StadiumFigures {
  const layout = resolvePlanLayout(spec)
  let exitMinutes: number | null = null
  let exitTierId: string | null = null
  for (const tier of spec.tiers) {
    if (!tier.sections.some((section) => isSectionBuilt(section, layout))) continue
    const minutes = tierExitMinutes(tier)
    if (exitMinutes === null || minutes > exitMinutes) {
      exitMinutes = minutes
      exitTierId = tier.id
    }
  }
  const bySeats = capacityCategory(capacity)
  const byField = pitchCategoryLimit(spec.field)
  return {
    exitMinutes,
    exitTierId,
    turnstiles: turnstilesNeeded(capacity),
    uefaCategory: uefaCategory(spec.field, capacity),
    categoryLimitedByField: byField < bySeats,
  }
}
