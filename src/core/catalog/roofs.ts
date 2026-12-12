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
    id: 'c04', name: 'Lâmina fina', hint: 'Laje finíssima, com uma fita de luz acesa ao longo da borda.', level: 'advanced', theme: 'light', pair: 'f45',
    main: '#2a2e33', accent: '#7fd6ff', finish: 'satin',
    surface: { form: 'slab', thickness: 0.12 }, // (a look)
    edge: { height: 0.25, color: 'accent', glow: 0.9 }, // (a look)
  },
  {
    id: 'c06', name: 'Persianas', hint: 'Lâminas inclinadas com frestas de luz entre elas.', level: 'medium', theme: 'metal', pair: 'f12',
    main: '#cfd4d8', accent: '#59616a',
    surface: { form: 'open' },
    frame: { color: 'accent', size: 0.3, beams: 10 }, // (a look)
    pieces: [{ shape: 'box', width: 9, length: 1.6, height: 0.1, every: 2.6, tilt: 30, colors: ['main'], variation: 0.06 }], // (a look)
  },
  {
    id: 'c07', name: 'Vidro com caixilhos', hint: 'Quadros de vidro claro presos em uma grade de aço.', level: 'medium', theme: 'glass', pair: 'f06',
    main: '#b7dbe6', accent: '#3d4a55', finish: 'glass',
    surface: { form: 'slab', thickness: 0.12 }, // (a look)
    frame: { color: 'accent', size: 0.25, beams: 5, rows: 5 }, // (a look)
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
    id: 'c11', name: 'Cascos virados', hint: 'Cascos de barco de cabeça para baixo, lado a lado, com quilha no alto.', level: 'advanced', theme: 'metal', pair: 'f60',
    main: '#3f6f8f', accent: '#e8d9b0', finish: 'satin',
    surface: { form: 'hull', bay: 10, row: 20, rise: 3.2, colors: ['main', 'accent'], pick: 'sides' }, // (a look)
  },
  {
    id: 'c12', name: 'Cobertura verde', hint: 'Laje grossa coberta de grama e arbustos espalhados.', level: 'medium', theme: 'nature', pair: 'f56',
    main: '#6f9a4b', accent: '#d8dccf',
    surface: { form: 'slab', thickness: 0.9, colors: ['main'] }, // (a look)
    edge: { height: 0.9, color: 'accent' }, // (a look)
    pieces: [{ shape: 'bush', width: 2.4, length: 2.4, height: 1.2, every: 3.4, jitter: 0.5, density: 0.6, colors: ['#4e7d3a', '#7fae52', '#9bc26a'], pick: 'random', variation: 0.15 }], // (a look)
  },
  {
    id: 'c13', name: 'Onda contínua', hint: 'A borda sobe e desce três vezes em volta do estádio.', level: 'medium', theme: 'metal', pair: 'f47',
    main: '#e6e9ec', accent: '#2f6f9f', finish: 'satin',
    surface: { form: 'slab', thickness: 0.3 },
    edge: { height: 0.5, color: 'accent' },
    shape: { height: [2, 8, 14, 8, 2, 8, 14, 8, 2, 8, 14, 8] }, // (a look)
  },
  {
    id: 'c14', name: 'Nuvem', hint: 'Gomos baixos e arredondados, lado a lado.', level: 'medium', theme: 'fabric', pair: 'f41',
    main: '#f7f8f8', accent: '#b9c2c9',
    surface: { form: 'puff', bay: 14, row: 13, rise: 2.8 }, // (a look)
  },
  {
    id: 'c15', name: 'Casca orgânica', hint: 'Uma casca lisa e curva que avança além da fachada.', level: 'advanced', theme: 'nature', pair: 'f40',
    main: '#e9e4d8', accent: '#9b8f78', finish: 'satin',
    surface: { form: 'vault', bay: 14, row: 12, rise: 5 }, // (a look)
    shape: { outer: around(3, 4, 3, 2), height: around(1, 3, 2, 0) }, // (a look)
  },
  {
    id: 'c16', name: 'Asa', hint: 'Laterais altas e fundos baixos, como duas asas.', level: 'medium', theme: 'metal', pair: 'f11',
    main: '#dfe3e6', accent: '#3a4149', finish: 'satin',
    surface: { form: 'slab', thickness: 0.35 },
    edge: { height: 0.7, color: 'accent' },
    shape: { height: around(0, 1.5, 6, 10), outer: around(1, 2, 5, 8) }, // (a look)
  },
  {
    id: 'c17', name: 'Borda de caldeirão', hint: 'A beirada da cobertura se curva para cima, como a boca de um caldeirão.', level: 'medium', theme: 'masonry', pair: 'f44',
    main: '#d9c7a0', accent: '#8c6f45',
    surface: { form: 'lip', bay: 12, row: 10, rise: 7 }, // (a look)
    edge: { height: 1.6, color: 'accent' }, // (a look)
  },
  {
    id: 'c18', name: 'Espiral aberta', hint: 'Sobe e se alarga girando em volta do estádio, como um caracol.', level: 'advanced', theme: 'graphic', pair: 'f48',
    main: '#f2f2ef', accent: 'primary',
    surface: { form: 'petal', bay: 45, rise: 2, twist: 1.2, colors: ['main', 'accent'], pick: 'bays' }, // (a look)
    edge: { height: 2, color: 'accent' },
    shape: { outer: [0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 4], height: [0, 2, 4, 6, 8, 10, 12, 14, 16, 18, 18, 9] }, // (a look)
  },
  {
    id: 'c20', name: 'Picos de tenda', hint: 'Cones de lona em volta de todo o estádio.', level: 'medium', theme: 'fabric', pair: 'f29',
    main: '#f3f0e6', accent: '#8a8f96', finish: 'fabric',
    surface: { form: 'peak', bay: 18, row: 18, rise: 7 }, // (a look)
    frame: { color: 'accent', size: 0.3, posts: 1.5 },
  },
  {
    id: 'c21', name: 'Almofadas translúcidas', hint: 'Almofadas infladas de plástico leitoso entre vigas finas.', level: 'advanced', theme: 'glass', pair: 'f06',
    main: '#dff1f3', accent: '#7a8791', finish: 'fabric',
    surface: { form: 'puff', bay: 8, row: 8, rise: 1.6 }, // (a look)
    frame: { color: 'accent', size: 0.35, beams: 8, rows: 8 }, // (a look)
  },
  {
    id: 'c22', name: 'Velas', hint: 'Triângulos de lona retorcidos, como velas de barco ao vento.', level: 'medium', theme: 'fabric', pair: 'f42',
    main: '#f4f1e8', accent: '#2e6f9e', finish: 'fabric',
    surface: { form: 'sail', bay: 24, rise: 5, colors: ['main', 'accent'], pick: 'bays' }, // (a look)
  },
  {
    id: 'c23', name: 'Guarda-sóis', hint: 'Módulos quadrados, cada um com o seu mastro.', level: 'medium', theme: 'graphic', pair: 'f09',
    main: 'primary', accent: '#f1f1ee',
    surface: { form: 'pyramid', bay: 12, row: 12, rise: 3.2, colors: ['main', 'accent'], pick: 'checker' }, // (a look)
    frame: { color: '#8a8f96', size: 0.3, posts: 1.2 },
  },
  {
    id: 'c24', name: 'Circo', hint: 'Picos altos de lona em duas cores, como uma tenda de circo.', level: 'medium', theme: 'fabric', pair: 'f42',
    main: 'primary', accent: '#f4f1e8', finish: 'fabric',
    surface: { form: 'peak', bay: 30, row: 26, rise: 8, colors: ['main', 'accent'], pick: 'sides' }, // (a look)
    frame: { color: '#7b8187', size: 0.35, posts: 1 }, // (a look)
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
    id: 'c27', name: 'Agulha central', hint: 'Roda de cabos com uma agulha alta no meio, acesa à noite.', level: 'advanced', theme: 'light', pair: 'f37',
    main: '#2f3a46', accent: '#ff9d3c', finish: 'fabric',
    surface: { form: 'slab', thickness: 0.15 },
    frame: { color: '#6f7780', size: 0.3, beams: 14 },
    crown: { kind: 'wheel', spacing: 12, ring: 1.2, height: 8, hub: 22, color: 'accent', cable: '#b9c0c7', glow: 0.6 }, // (a look)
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
    id: 'c33', name: 'Claraboia em vitral', hint: 'Painéis de vidro colorido presos em uma malha escura e fina.', level: 'advanced', theme: 'glass', pair: 'f23',
    main: '#d63b3b', accent: '#2a6fd6', finish: 'glass',
    surface: { form: 'facet', bay: 9, row: 8, rise: 6, colors: ['main', 'accent', '#e8b923', '#2fa05a', '#8a3fc2', '#f07a2a'], pick: 'random' }, // (a look)
    bars: [{ pattern: 'triangles', width: 0.22, height: 0.3, colors: ['#1d2126'] }], // (a look)
  },
  {
    id: 'c34', name: 'Bolhas unidas', hint: 'Grandes bolhas translúcidas coladas umas nas outras.', level: 'advanced', theme: 'glass', pair: 'f31',
    main: '#cfeaf2', accent: '#8fb8c6', finish: 'glass',
    surface: { form: 'puff', bay: 18, row: 17, rise: 8, colors: ['main', 'accent'], pick: 'checker' }, // (a look)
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
    id: 'c39', name: 'Persiana retrátil', hint: 'Lona recolhida em pregas finas, presa a um trilho na borda.', level: 'advanced', theme: 'fabric', pair: 'f38',
    main: '#b5523b', accent: '#f0e4cf', finish: 'fabric',
    surface: { form: 'pleat', bay: 7, rise: 2, grow: 0.15, colors: ['main', 'accent'], pick: 'sides' }, // (a look)
    edge: { height: 1.2, color: 'accent' }, // (a look)
  },
  {
    id: 'c40', name: 'Escamas', hint: 'Placas curvas sobrepostas, como escamas de peixe.', level: 'advanced', theme: 'metal', pair: 'f13',
    main: '#4fa08c', accent: '#17423c', finish: 'satin',
    surface: { form: 'slab', thickness: 0.3, colors: ['accent'] },
    pieces: [{ shape: 'scale', width: 7, length: 5.5, height: 0.9, fill: [1.1, 1.3], tilt: 12, colors: ['main', ['main', -0.28]], pick: 'rows', variation: 0.12 }], // (a look)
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
  {
    id: 'c43', name: 'Estrela', hint: 'Poucas vigas claras e grossas que formam uma estrela vista de cima.', level: 'medium', theme: 'graphic', pair: 'f22',
    main: '#2b3138', accent: '#e9e7df',
    surface: { form: 'slab', thickness: 0.3 },
    edge: { height: 0.5, color: 'accent' }, // (a look)
    bars: [{ pattern: 'cross', spacing: 24, reach: 2, width: 2.6, height: 0.5, colors: ['accent'] }], // (a look)
  },
  {
    id: 'c44', name: 'Copa de árvore', hint: 'Galhos marrons sob uma copa de folhas verdes e translúcidas.', level: 'advanced', theme: 'nature', pair: 'f28',
    main: '#b9d9a0', accent: '#6b4a2f', finish: 'fabric',
    surface: { form: 'vault', bay: 12, row: 12, rise: 3 }, // (a look)
    bars: [{ pattern: 'nest', spacing: 10, reach: 2, width: 0.9, height: 0.7, colors: ['accent', ['accent', -0.15]], variation: 0.12 }], // (a look)
    pieces: [{ shape: 'bush', width: 7, length: 6, height: 2.2, fill: [1.1, 1.1], jitter: 0.5, density: 0.5, colors: ['#3f8a35', '#6cb04a', '#9ccf63'], pick: 'random', variation: 0.15 }], // (a look)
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
