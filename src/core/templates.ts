// Ready-made stadiums to start from (phase 21). Each template is just a full StadiumSpec built
// by a pure function: choosing one replaces the stadium being edited (like "Novo estádio"), so a
// shared link shows the stadium, never "the template". Every name here is fictitious.

import { DEFAULT_BENCHES } from './benches'
import { defaultFreePoints } from './freePlan'
import { createDefaultSpec, createTierSections, type StadiumSpec, type Tier } from './spec'

export type TemplateId = 'oval-cauldron' | 'compact-arena' | 'classic-columns' | 'modern-arena' | 'olympic' | 'desert' | 'd-stand' | 'cove'

export interface StadiumTemplate {
  id: TemplateId
  /** Name shown in the list (pt-BR). */
  name: string
  /** One short line about it (pt-BR). */
  description: string
  /** The two club colors, for the swatch in the list. */
  colors: [string, string]
  create: () => StadiumSpec
}

type TierOptions = Partial<Omit<Tier, 'id' | 'level' | 'sections'>> & { corners?: boolean }

/** A tier with the usual measures; level 0 starts 8 m from the field, the others right behind. */
function tier(level: 0 | 1 | 2, rows: number, options: TierOptions = {}): Tier {
  const { corners = true, ...rest } = options
  const id = `tier-${level}`
  const riser = level === 0 ? 0.4 : level === 1 ? 0.5 : 0.55
  return {
    id,
    level,
    rows,
    rowDepth: 0.8 + 0.05 * level,
    riserHeight: riser,
    rake: 'constant',
    topRiserHeight: riser,
    baseHeight: level === 0 ? 1 : 2.5,
    setback: level === 0 ? 8 : 0,
    aisleEvery: 20,
    ...rest,
    sections: createTierSections(id, true, corners),
  }
}

/** A fresh default stadium with a name, a club and its colors. */
function base(stadiumName: string, clubName: string, primary: string, secondary: string, seat = primary): StadiumSpec {
  const spec = createDefaultSpec()
  spec.meta = { stadiumName, clubName, colors: { primary, secondary, seat } }
  return spec
}

/** Oval with two steep tiers, open to the sky, light bars over the sides. */
function ovalCauldron(): StadiumSpec {
  const spec = base('Estádio Caldeirão do Vale', 'Clube Atlético Brasa', '#b3221e', '#1a1a1a')
  spec.layout = { ...spec.layout, shape: 'oval', ovalEndSpace: 12 }
  spec.tiers = [
    tier(0, 24, { rake: 'progressive', topRiserHeight: 0.6 }),
    tier(1, 20, { riserHeight: 0.6, topRiserHeight: 0.7, rake: 'progressive' }),
  ]
  spec.roof = { coverage: 'none', style: 'flat', color: '#d9d9d9' }
  spec.lighting = { floodlights: 'bars' }
  spec.pitch = { pattern: 'stripes' }
  spec.benches = { ...DEFAULT_BENCHES }
  spec.surroundings = { environment: 'city', elements: ['plaza', 'parking', 'streets', 'trees'] }
  return spec
}

/** One tier, rounded, fully covered: a small club's home. */
function compactArena(): StadiumSpec {
  const spec = base('Arena Maré Verde', 'Esporte Clube Maré Verde', '#1f7a3e', '#ffffff')
  spec.tiers = [tier(0, 24)]
  spec.roof = { coverage: 'full', style: 'metal', color: '#c9ccd1' }
  spec.lighting = { floodlights: 'roof-edge' }
  spec.facade = { style: 'metal' }
  spec.sign = { sides: 'main' }
  spec.pitch = { pattern: 'checker' }
  spec.benches = { ...DEFAULT_BENCHES }
  spec.exits = 'stairs'
  spec.surroundings = { environment: 'city', elements: ['plaza', 'parking', 'streets', 'trees'] }
  return spec
}

/** Four separate stands, a roof held by masts on the sides, floodlight masts on the stands. */
function classicColumns(): StadiumSpec {
  const spec = base('Estádio dos Ferroviários', 'Ferroviário Futebol Clube', '#1d3461', '#f2f2f2')
  spec.layout = { ...spec.layout, shape: 'rectangular' }
  spec.tiers = [tier(0, 28), tier(1, 18)]
  spec.roof = { coverage: 'partial', sectionCoverage: { north: 'none', south: 'none' }, style: 'flat', structure: 'masts', color: '#e0ddd5' }
  spec.lighting = { floodlights: 'towers' }
  spec.facade = { style: 'concrete' }
  spec.sign = { sides: 'main' }
  spec.benches = { ...DEFAULT_BENCHES, style: 'sunken' }
  spec.exits = 'stairs'
  spec.surroundings = { environment: 'park', elements: ['plaza', 'parking', 'trees'] }
  return spec
}

/** Three tiers under a translucent membrane, LED on the outside and screens in the corners. */
function modernArena(): StadiumSpec {
  const spec = base('Arena Horizonte', 'Horizonte Esporte Clube', '#5b2a86', '#f5c400')
  spec.tiers = [
    tier(0, 25),
    tier(1, 18, { boxes: { style: 'glass', placement: 'sides' } }),
    tier(2, 17),
  ]
  spec.roof = { coverage: 'full', style: 'membrane', material: 'translucent', color: '#f4f4f2' }
  spec.lighting = { floodlights: 'ring', facade: { pattern: 'waves' } }
  spec.facade = { style: 'cushions' }
  spec.screens = { positions: ['corners'], size: 'medium', content: 'rotate' }
  spec.boards = { kind: 'led', texts: ['HORIZONTE', 'BEBIDA GELADA', 'SEGURO AMIGO'], background: '#111111', textColor: '#f5c400' }
  spec.sign = { sides: 'all' }
  spec.pitch = { pattern: 'stripes' }
  spec.benches = { ...DEFAULT_BENCHES, seatModel: 'armchair' }
  spec.exits = 'ramps'
  spec.surroundings = { environment: 'city', elements: ['plaza', 'parking', 'streets', 'trees'] }
  return spec
}

/** Oval with an athletics track, roofs only over the long sides. */
function olympic(): StadiumSpec {
  const spec = base('Estádio Olímpico do Parque', 'União Esportiva Parque', '#0f5c8c', '#ffffff')
  spec.layout = { ...spec.layout, shape: 'oval', ovalEndSpace: 30, track: { enabled: true, color: '#b5523b' } }
  spec.tiers = [tier(0, 28), tier(1, 22)]
  spec.roof = { coverage: 'none', sectionCoverage: { east: 'full', west: 'full' }, style: 'arch', structure: 'truss', color: '#e8e8e8' }
  spec.lighting = { floodlights: 'roof-edge' }
  spec.screens = { positions: ['ends'], size: 'large', content: 'score' }
  spec.sign = { sides: 'main' }
  spec.benches = { ...DEFAULT_BENCHES }
  spec.exits = 'ramps'
  spec.surroundings = { environment: 'park', elements: ['plaza', 'parking', 'streets', 'trees'] }
  return spec
}

/** Square, sand-colored walls with the dune theme, in the desert. */
function desert(): StadiumSpec {
  const spec = base('Estádio das Dunas', 'Oásis Futebol Clube', '#c8781e', '#3b2a1a')
  spec.layout = { ...spec.layout, shape: 'square' }
  spec.tiers = [tier(0, 22), tier(1, 14)]
  spec.roof = { coverage: 'partial', style: 'membrane', color: '#efe6d2' }
  spec.lighting = { floodlights: 'roof-edge' }
  spec.facade = { style: 'concrete', color: '#d9c29a' }
  spec.decoration = { theme: 'dune' }
  spec.sign = { sides: 'main' }
  spec.benches = { ...DEFAULT_BENCHES }
  spec.exits = 'stairs'
  spec.surroundings = { environment: 'desert', elements: ['plaza', 'parking', 'streets'] }
  return spec
}

/**
 * A "D" (phase 26): three steep sides with three tiers, and a fourth straight side (east) with a few
 * rows and a wall of boxes behind them; the corners next to it are ramps.
 */
function dStand(): StadiumSpec {
  const spec = base('Estádio da Ladeira', 'Clube Atlético Ribeira', '#7a1f3d', '#f2e6c9')
  spec.tiers = [
    // Steep, but the top step stays under ~34° (REFERENCIAS.md, section 1: inclinação máxima).
    tier(0, 22, { rake: 'progressive', topRiserHeight: 0.52 }),
    tier(1, 16, { riserHeight: 0.5, topRiserHeight: 0.56, rake: 'progressive' }),
    tier(2, 14, { riserHeight: 0.55, topRiserHeight: 0.6, rake: 'progressive' }),
  ].map((t) => ({
    ...t,
    sections: t.sections.map((section) => {
      if (section.placement.kind !== 'side' || section.placement.side !== 'east') return section
      // The flat side: a few rows and a wall of 3 floors of boxes (REFERENCIAS.md, section 6); nothing above.
      if (t.level === 0) return { ...section, override: { rows: 8 }, boxWall: { floors: 3, style: 'balcony' as const } }
      return { ...section, enabled: false }
    }),
  }))
  // A partial roof: on the flat side it starts on top of the wall.
  spec.roof = { coverage: 'partial', style: 'metal', color: '#cfd2d6' }
  spec.lighting = { floodlights: 'roof-edge' }
  spec.pitch = { pattern: 'stripes' }
  spec.benches = { ...DEFAULT_BENCHES }
  spec.exits = 'stairs'
  spec.surroundings = { environment: 'city', elements: ['plaza', 'streets', 'trees'] }
  return spec
}

/**
 * Phase 28: a free plan. The main side (west) is long and straight; the other side and the ends make an
 * open curve, like a shell facing the field. The ends mirror each other.
 */
function cove(): StadiumSpec {
  const spec = base('Estádio da Enseada', 'Sport Clube Maré Alta', '#0f5c6e', '#f4c542')
  const points = defaultFreePoints(spec.field)
  // West (slots 8, 9, 10): on one straight line. East (slots 2, 3, 4): pushed out, a gentle bulge.
  const west = points[9][1]
  for (const i of [8, 10]) points[i] = [points[i][0] * COVE_WEST_STRETCH, west]
  for (const i of [2, 3, 4]) points[i] = [points[i][0], points[i][1] + COVE_EAST_BULGE]
  spec.layout = { ...spec.layout, shape: 'free', free: { points, mirror: 'ends' } }
  spec.tiers = [tier(0, 24, { rake: 'progressive', topRiserHeight: 0.5 }), tier(1, 16, { riserHeight: 0.5, topRiserHeight: 0.55, rake: 'progressive' })]
  spec.roof = { coverage: 'full', style: 'metal', color: '#dfe3e6' }
  spec.lighting = { floodlights: 'roof-edge' }
  spec.pitch = { pattern: 'stripes' }
  spec.benches = { ...DEFAULT_BENCHES }
  spec.exits = 'stairs'
  spec.sign = { sides: 'main' }
  spec.surroundings = { environment: 'city', elements: ['plaza', 'streets', 'trees'] }
  return spec
}

/** The cove's shape (a look, not a rule): how much the straight west side reaches toward the corners, and the east bulge (m). */
const COVE_WEST_STRETCH = 1.05
const COVE_EAST_BULGE = 8

export const STADIUM_TEMPLATES: readonly StadiumTemplate[] = [
  { id: 'oval-cauldron', name: 'Caldeirão Oval', description: 'Oval de dois anéis bem inclinados, sem cobertura, com barras de luz sobre as laterais.', colors: ['#b3221e', '#1a1a1a'], create: ovalCauldron },
  { id: 'compact-arena', name: 'Arena Compacta', description: 'Um anel só, cantos arredondados e cobertura completa.', colors: ['#1f7a3e', '#ffffff'], create: compactArena },
  { id: 'classic-columns', name: 'Clássico de Colunas', description: 'Quatro arquibancadas separadas, cobertura com mastros nas laterais e refletores no alto da arquibancada.', colors: ['#1d3461', '#f2f2f2'], create: classicColumns },
  { id: 'modern-arena', name: 'Arena Moderna', description: 'Três anéis, cobertura translúcida, fachada de LED e telões nos cantos.', colors: ['#5b2a86', '#f5c400'], create: modernArena },
  { id: 'olympic', name: 'Estádio Olímpico', description: 'Oval com pista de atletismo e cobertura em arco nas laterais, num parque.', colors: ['#0f5c8c', '#ffffff'], create: olympic },
  { id: 'desert', name: 'Estádio do Deserto', description: 'Quadrado, com decoração de dunas e fachada cor de areia, no deserto.', colors: ['#c8781e', '#3b2a1a'], create: desert },
  { id: 'cove', name: 'Estádio da Enseada', description: 'Planta livre: a lateral principal reta e o resto numa curva aberta, como uma concha virada para o campo.', colors: ['#0f5c6e', '#f4c542'], create: cove },
  { id: 'd-stand', name: 'Estádio em D', description: 'Três lados íngremes de três anéis e um lado reto, baixo, com um paredão de camarotes.', colors: ['#7a1f3d', '#f2e6c9'], create: dStand },
]

/** A fresh copy of a template's stadium. */
export function createFromTemplate(id: TemplateId): StadiumSpec {
  const template = STADIUM_TEMPLATES.find((t) => t.id === id)
  if (!template) throw new Error(`Unknown template: ${id}`)
  return template.create()
}
