// Facades of the catalogue (phase 29): the first one of every engine (good examples to copy). One row of data each, listed in
// docs/CATALOGO.md; the meaning of every field is in types.ts. Sizes are a look, not a norm.

import type { FacadeDesign } from './types'

export const BASE_FACADES: readonly FacadeDesign[] = [
  {
    id: 'f07', name: 'Tijolo à vista', hint: 'Tijolos em fiadas, em tons próximos.', level: 'simple', theme: 'masonry', pair: 'c03',
    main: '#a4553a', accent: '#d8cbb8',
    skin: { color: 'main', paint: { pattern: 'brick', tile: 3, cells: 6, colors: ['accent', 'main', ['main', -0.15], ['main', 0.12]] } },
  },
  {
    id: 'f10', name: 'Brise vertical', hint: 'Lâminas verticais, todas na mesma direção.', level: 'simple', theme: 'metal', pair: 'c06',
    main: '#e6e8ea', accent: '#3a4048',
    skin: { color: 'accent' },
    layers: [{ kind: 'grid', shape: 'box', width: 1.6, depth: 0.9, fill: [0.12, 1], turn: 25, colors: ['main'] }],
  },
  {
    id: 'f13', name: 'Escamas metálicas', hint: 'Placas curvas sobrepostas, como a pele de um peixe.', level: 'medium', theme: 'metal', pair: 'c40',
    main: '#c3cad1', accent: '#8b97a3', profile: 'belly',
    skin: { color: ['accent', -0.4] },
    layers: [{ kind: 'grid', shape: 'scale', width: 2.6, height: 2, depth: 0.18, fill: [1, 1.45], shift: 0.5, tilt: -8, colors: ['main', ['main', -0.12], 'accent'], pick: 'random', variation: 0.08 }],
  },
  {
    id: 'f14', name: 'Losangos inflados', hint: 'Almofadas em losango que acendem à noite, cada uma com a sua cor.', level: 'advanced', theme: 'light', pair: 'c23',
    main: 'primary', accent: 'secondary', profile: 'belly',
    skin: { color: '#3a3f46' },
    layers: [{ kind: 'grid', shape: 'diamond', width: 5, height: 2.6, depth: 0.7, fill: [0.97, 1.94], shift: 0.5, colors: ['main', ['main', 0.5], 'accent'], pick: 'patches', glow: 0.9 }],
  },
  {
    id: 'f24', name: 'Ninho de vigas', hint: 'Vigas de aço cruzadas em várias direções, como um ninho.', level: 'advanced', theme: 'metal', pair: 'c26',
    main: '#b9bdc2', accent: '#7d2f2a', profile: 'belly',
    skin: { color: 'accent', glow: 0.5 },
    layers: [{ kind: 'bars', layout: 'nest', spacing: 4.5, width: 0.9, depth: 0.5, colors: ['main', ['main', -0.12]], pick: 'random' }],
  },
  {
    id: 'f30', name: 'Bolhas vazadas', hint: 'Casca lisa com furos ovais de vários tamanhos.', level: 'advanced', theme: 'light', pair: 'c14',
    main: '#c9ced3', accent: '#ffd9a0', profile: 'belly',
    skin: { color: 'main', finish: 'satin', glow: 1, paint: { pattern: 'bubbles', tile: 22, cells: 6, colors: ['main'], amount: 0.6 } },
  },
  {
    id: 'f39', name: 'Cristal', hint: 'Facetas grandes e afiadas que acendem à noite.', level: 'advanced', theme: 'glass', pair: 'c10',
    main: '#8fbcd6', accent: 'secondary',
    skin: { color: 'main', finish: 'satin', glow: 0.6, relief: { form: 'crystal', size: 8, depth: 1.5 } },
  },
  {
    id: 'f47', name: 'Fitas onduladas', hint: 'Faixas que sobem e descem em volta do estádio.', level: 'advanced', theme: 'graphic', pair: 'c13',
    main: 'primary', accent: 'secondary',
    skin: { color: ['main', -0.5] },
    layers: [{ kind: 'bands', spacing: 3, height: 1.7, depth: 0.5, waves: 8, rise: 2.5, colors: ['main', 'accent', ['main', 0.35]], pick: 'rows', glow: 0.3 }],
  },
  {
    id: 'f50', name: 'Arcada clássica', hint: 'Arcos redondos em andares, com fundo escuro.', level: 'simple', theme: 'masonry', pair: 'c03',
    main: '#dcc9a6', accent: '#4a3d30',
    skin: { color: 'accent', glow: 0.5 },
    layers: [
      { kind: 'grid', shape: 'archRound', width: 6, height: 9, depth: 0.9, fill: [1, 0.94], colors: ['main'] },
      { kind: 'bands', spacing: 9, height: 0.6, depth: 1.1, colors: [['main', 0.2]] },
    ],
  },
]
