// The roofs of the catalogue (phase 30). One row of data each, listed in docs/CATALOGO.md; the meaning
// of every field is in roofTypes.ts. Sizes are a look, not a norm. c01, c02, c05, c19, c25, c35 and c38
// are the styles of before (phase 12) and stay in the old controls.

import type { PlainRoofStyle, Roof } from '../spec'
import type { RoofDesign } from './roofTypes'
import type { Palette } from './tones'

/** Twelve points with the same value at mirrored places: middle of the ends, near the ends, near the sides, middle of the sides. */
const around = (ends: number, nearEnds: number, nearSides: number, sides: number): readonly number[] => [
  ends, nearEnds, nearSides, sides, nearSides, nearEnds, ends, nearEnds, nearSides, sides, nearSides, nearEnds,
]

export const ROOFS: readonly RoofDesign[] = [
  {
    id: 'c03', name: 'Telhado de telhas', hint: 'Fileiras de telhas de barro, uma sobre a outra.', level: 'simple', theme: 'masonry', pair: 'f07',
    main: '#b5573a', accent: '#6e3524',
    surface: { form: 'courses', row: 1.8, rise: 0.25, colors: ['main', ['main', -0.14], ['main', 0.08]], pick: 'rows', ribs: 0.5 }, // (a look)
    edge: { height: 0.6, color: 'accent' },
  },
  {
    id: 'c08', name: 'Telhado solar', hint: 'Placas solares em fileiras sobre uma laje clara.', level: 'advanced', theme: 'glass', pair: 'f57',
    main: '#1c3a63', accent: '#d4d8dc',
    surface: { form: 'slab', thickness: 0.4, colors: ['accent'] },
    pieces: [{ shape: 'box', width: 5, length: 2.4, height: 0.12, every: 3.4, fill: [0.97, 0.97], tilt: 10, colors: ['main'], variation: 0.12 }], // (a look)
  },
  {
    id: 'c09', name: 'Leque plissado', hint: 'Pregas afiadas que se abrem como um leque.', level: 'advanced', theme: 'fabric', pair: 'f41',
    main: '#ece6d8', accent: '#8a8f96',
    surface: { form: 'pleat', bay: 6, rise: 2.4, grow: 0.4, colors: ['main', ['main', -0.13]], pick: 'sides' }, // (a look)
  },
  {
    id: 'c10', name: 'Origami', hint: 'Dobras em triângulos, como papel dobrado.', level: 'advanced', theme: 'graphic', pair: 'f39',
    main: '#f2f2ef', accent: '#8a8f96',
    surface: { form: 'origami', bay: 11, row: 8, rise: 2.8 }, // (a look)
  },
  {
    id: 'c14', name: 'Nuvem', hint: 'Gomos baixos e arredondados, lado a lado.', level: 'medium', theme: 'fabric', pair: 'f41',
    main: '#f7f8f8', accent: '#b9c2c9',
    surface: { form: 'puff', bay: 14, row: 13, rise: 2.8 }, // (a look)
  },
  {
    id: 'c16', name: 'Asa', hint: 'Laterais altas e fundos baixos, como duas asas.', level: 'medium', theme: 'metal', pair: 'f11',
    main: '#dfe3e6', accent: '#3a4149', finish: 'satin',
    surface: { form: 'slab', thickness: 0.35 },
    edge: { height: 0.7, color: 'accent' },
    shape: { height: around(0, 1.5, 6, 10), outer: around(1, 2, 5, 8) }, // (a look)
  },
  {
    id: 'c20', name: 'Picos de tenda', hint: 'Cones de lona em volta de todo o estádio.', level: 'medium', theme: 'fabric', pair: 'f29',
    main: '#f3f0e6', accent: '#8a8f96', finish: 'fabric',
    surface: { form: 'peak', bay: 18, row: 18, rise: 7 }, // (a look)
    frame: { color: 'accent', size: 0.3, posts: 1.5 },
  },
  {
    id: 'c23', name: 'Guarda-sóis', hint: 'Módulos quadrados, cada um com o seu mastro.', level: 'medium', theme: 'graphic', pair: 'f09',
    main: 'primary', accent: '#f1f1ee',
    surface: { form: 'pyramid', bay: 12, row: 12, rise: 3.2, colors: ['main', 'accent'], pick: 'checker' }, // (a look)
    frame: { color: '#8a8f96', size: 0.3, posts: 1.2 },
  },
  {
    id: 'c26', name: 'Roda de cabos', hint: 'Um anel externo e um interno, ligados por cabos como uma roda.', level: 'advanced', theme: 'metal', pair: 'f25',
    main: '#f1efe8', accent: '#e8eaec', finish: 'fabric',
    surface: { form: 'slab', thickness: 0.15 },
    frame: { color: '#9aa1a8', size: 0.3, beams: 14 },
    crown: { kind: 'wheel', spacing: 14, ring: 1.6, height: 10, color: 'accent', cable: '#c9ced3' }, // (a look)
    system: 'wheel',
  },
  {
    id: 'c28', name: 'Estaiada', hint: 'Mastros inclinados nos quatro cantos, com leques de cabos.', level: 'medium', theme: 'metal', pair: 'f10',
    main: '#dfe3e6', accent: '#f4f5f6', finish: 'satin',
    surface: { form: 'slab', thickness: 0.35 },
    edge: { height: 0.8, color: 'accent' },
    crown: { kind: 'fan', spacing: 12, mast: 2.4, height: 34, lean: 10, color: 'accent', cable: '#d5dade' }, // (a look)
    system: 'masts',
  },
  {
    id: 'c29', name: 'Arco único', hint: 'Um arco alto atravessa o estádio e segura as laterais.', level: 'medium', theme: 'metal', pair: 'f25',
    main: '#e4e7e9', accent: '#f7f7f5', finish: 'satin',
    surface: { form: 'slab', thickness: 0.35 },
    crown: { kind: 'arch', count: 1, spacing: 9, width: 3, height: 48, color: 'accent', cable: '#d5dade', glow: 0.5 }, // (a look)
    system: 'arch',
  },
  {
    id: 'c30', name: 'Arcos gêmeos', hint: 'Dois arcos, um sobre a borda de cada lateral.', level: 'medium', theme: 'metal', pair: 'f50',
    main: '#eceeef', accent: 'primary', finish: 'satin',
    surface: { form: 'slab', thickness: 0.35 },
    crown: { kind: 'arch', count: 2, spacing: 8, width: 2.4, height: 26, color: 'accent', cable: '#d5dade', glow: 0.4 }, // (a look)
    system: 'arch',
  },
  {
    id: 'c31', name: 'Cúpula triangulada', hint: 'Triângulos de vidro presos em uma malha de aço.', level: 'advanced', theme: 'glass', pair: 'f16',
    main: '#a9d3e0', accent: '#eef1f3', finish: 'glass',
    surface: { form: 'facet', bay: 8, row: 7, rise: 7 }, // (a look)
    bars: [{ pattern: 'triangles', width: 0.32, height: 0.4, colors: ['accent'] }],
  },
  {
    id: 'c32', name: 'Colmeia translúcida', hint: 'Hexágonos claros sobre uma casca curva.', level: 'advanced', theme: 'glass', pair: 'f15',
    main: '#f0e3b8', accent: '#c98a2b', finish: 'fabric',
    surface: { form: 'vault', bay: 8, row: 7, rise: 6 }, // (a look)
    bars: [{ pattern: 'hex', width: 0.5, height: 0.5, colors: ['accent'] }],
  },
  {
    id: 'c36', name: 'Íris', hint: 'Pétalas em diagonal, como a lente de uma câmera.', level: 'advanced', theme: 'metal', pair: 'f16',
    main: '#d9dde0', accent: '#8f979e', finish: 'satin',
    surface: { form: 'petal', bay: 26, rise: 4, twist: 1, colors: ['main', 'accent'], pick: 'bays' }, // (a look)
    system: 'iris',
  },
  {
    id: 'c37', name: 'Pétalas de flor', hint: 'Pétalas largas com as pontas viradas para cima.', level: 'advanced', theme: 'nature', pair: 'f34',
    main: '#f3d9e0', accent: '#e3a9ba',
    surface: { form: 'petal', bay: 24, rise: 7, curl: 0.75, grow: 0.5, colors: ['main', 'accent'], pick: 'bays' }, // (a look)
  },
  {
    id: 'c41', name: 'Ninho fechado', hint: 'Vigas cruzadas em todas as direções, com lona entre elas.', level: 'advanced', theme: 'nature', pair: 'f25',
    main: '#efe9dc', accent: '#8d9298', finish: 'fabric',
    surface: { form: 'vault', bay: 12, row: 12, rise: 4 }, // (a look)
    bars: [{ pattern: 'nest', spacing: 9, reach: 3, width: 1.1, height: 0.8, colors: ['accent'], variation: 0.12 }],
  },
  {
    id: 'c42', name: 'Trama de cesto', hint: 'Fitas largas que se cruzam, como palha trançada.', level: 'medium', theme: 'nature', pair: 'f26',
    main: '#c79a5b', accent: '#8a6234',
    surface: { form: 'slab', thickness: 0.3, colors: [['accent', -0.35]] },
    bars: [{ pattern: 'cross', spacing: 7, reach: 3, width: 3.4, height: 0.3, colors: ['main', ['main', -0.16]], variation: 0.08 }], // (a look)
  },
]

const BY_ID = new Map(ROOFS.map((design) => [design.id, design]))

/** Whether the catalogue has this roof (for the validation of the stadium). */
export const isRoofDesign = (id: string): boolean => BY_ID.has(id)

/** What the roof of a stadium looks like: one of the plain styles, or a design of the catalogue. */
export type RoofLook = PlainRoofStyle | RoofDesign

export function roofLook(roof: Pick<Roof, 'style' | 'design'>): RoofLook {
  if (roof.style !== 'catalog') return roof.style
  return BY_ID.get(roof.design ?? '') ?? 'flat'
}

/** Whether the design has a tall structure over the roof, where the panels of the retractable roof would slide. */
export function hasCrown(roof: Pick<Roof, 'style' | 'design'>): boolean {
  const look = roofLook(roof)
  return typeof look !== 'string' && look.crown !== undefined
}

/** The colors of a design on a stadium: the ones the user picked, or the ones of the design. */
export function roofPalette(design: RoofDesign, roof: Pick<Roof, 'main' | 'accent'>, colors: { primary: string; secondary: string }): Palette {
  const own = (tone: RoofDesign['main']) => (tone === 'primary' || tone === 'secondary' ? colors[tone] : tone)
  return { main: roof.main ?? own(design.main), accent: roof.accent ?? own(design.accent), primary: colors.primary, secondary: colors.secondary }
}
