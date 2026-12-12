// Facades of the catalogue (phase 29): panels, bands and arches. One row of data each, listed in
// docs/CATALOGO.md; the meaning of every field is in types.ts. Sizes are a look, not a norm.

import type { FacadeDesign } from './types'

export const PANEL_FACADES: readonly FacadeDesign[] = [
  {
    id: 'f09', name: 'Ripas de madeira', hint: 'Ripas verticais com espaço irregular entre elas.', level: 'medium', theme: 'nature', pair: 'c12',
    main: '#b98a5a', accent: '#3b2a1e',
    skin: { color: 'accent' },
    layers: [{ kind: 'bars', layout: 'vertical', spacing: 1.2, width: 0.5, depth: 0.6, jitter: 0.6, colors: ['main', ['main', -0.15], ['main', 0.1]], pick: 'random' }], // (a look)
  },
  {
    id: 'f11', name: 'Brise torcido', hint: 'Lâminas que giram da base ao topo da parede.', level: 'advanced', theme: 'metal', pair: 'c16',
    main: '#d8dde2', accent: '#2f3a46',
    skin: { color: 'accent' },
    layers: [{ kind: 'grid', shape: 'box', width: 1.2, depth: 0.3, fill: [0.55, 1], turn: 15, twist: 70, colors: ['main'] }], // (a look)
  },
  {
    id: 'f12', name: 'Venezianas', hint: 'Lâminas horizontais inclinadas, como persianas gigantes.', level: 'simple', theme: 'metal', pair: 'c06',
    main: '#e9ecef', accent: '#59636e',
    skin: { color: 'accent' },
    layers: [{ kind: 'bands', spacing: 1.6, height: 1.1, depth: 0.7, tilt: 35, colors: ['main'] }], // (a look)
  },
  {
    id: 'f15', name: 'Colmeia', hint: 'Hexágonos em relevo, encaixados como favos.', level: 'medium', theme: 'graphic', pair: 'c32',
    main: '#f2b632', accent: '#3b3320',
    skin: { color: 'accent' },
    layers: [{ kind: 'grid', shape: 'hex', width: 3, height: 3.4, depth: 0.5, fill: [1.3, 1.1], shift: 0.5, colors: ['main', ['main', -0.12]], pick: 'random', variation: 0.06 }], // (a look)
  },
  {
    id: 'f16', name: 'Triângulos facetados', hint: 'Triângulos em duas camadas, cada um com uma inclinação.', level: 'advanced', theme: 'glass', pair: 'c31',
    main: '#bcd3e3', accent: '#26394a',
    skin: { color: 'accent', finish: 'satin' },
    layers: [
      { kind: 'grid', shape: 'triangle', width: 4, height: 3.5, depth: 0.5, fill: [1, 1], tilt: 12, colors: ['main', ['main', -0.15], ['main', 0.15]], pick: 'random', variation: 0.1 },
      { kind: 'grid', shape: 'triangleDown', width: 4, height: 3.5, depth: 0.5, fill: [1, 1], shift: 0.5, tilt: -12, colors: ['main', ['main', 0.2]], pick: 'random' },
    ], // (a look)
  },
  {
    id: 'f17', name: 'Pirâmides', hint: 'Pontas quadradas em relevo por toda a parede.', level: 'medium', theme: 'masonry', pair: 'c10',
    main: '#c9bfae', accent: '#6d6458',
    skin: { color: 'accent' },
    layers: [{ kind: 'grid', shape: 'pyramid', width: 2.2, height: 2.2, depth: 0.9, fill: [1, 1], colors: ['main', ['main', -0.1]], pick: 'checker' }], // (a look)
  },
  {
    id: 'f45', name: 'Lâmina negra', hint: 'Pele escura e lisa cortada por fitas finas de luz.', level: 'advanced', theme: 'light', pair: 'c04',
    main: '#7fe0ff', accent: '#14171c', profile: 'taper',
    skin: { color: 'accent', finish: 'satin' },
    layers: [{ kind: 'bands', spacing: 5, height: 0.25, depth: 0.1, colors: ['main'], glow: 1 }], // (a look)
  },
  {
    id: 'f46', name: 'Anéis empilhados', hint: 'Faixas horizontais altas e fundas em dois tons.', level: 'medium', theme: 'graphic', pair: 'c05',
    main: 'primary', accent: 'secondary', profile: 'belly',
    skin: { color: ['main', -0.35] },
    layers: [{ kind: 'bands', spacing: 5, height: 3.6, depth: 1.1, colors: ['main', 'accent'], pick: 'rows' }], // (a look)
  },
  {
    id: 'f48', name: 'Espiral', hint: 'Uma fita contínua que sobe girando em volta do estádio.', level: 'advanced', theme: 'graphic', pair: 'c18',
    main: '#f4f4f0', accent: '#2a5c8a', profile: 'flare',
    skin: { color: 'accent' },
    layers: [{ kind: 'bands', spacing: 3, height: 1.3, depth: 0.7, spiral: true, colors: ['main'] }], // (a look)
  },
  {
    id: 'f49', name: 'Terraços verdes', hint: 'Varandas em cada andar com fileiras de plantas.', level: 'medium', theme: 'nature', pair: 'c12',
    main: '#4f8a3c', accent: '#d9d2c4',
    skin: { color: ['accent', -0.55] },
    layers: [
      { kind: 'bands', spacing: 4, height: 0.5, depth: 1, colors: ['accent'] },
      { kind: 'grid', shape: 'bush', width: 2.2, height: 4, depth: 0.8, fill: [1.1, 0.55], colors: ['main', ['main', -0.2], ['main', 0.15]], pick: 'random', variation: 0.1 },
    ], // (a look)
  },
  {
    id: 'f51', name: 'Arcada ogival', hint: 'Arcos em ponta, como nas catedrais, em vários andares.', level: 'medium', theme: 'masonry', pair: 'c17',
    main: '#cfc6b4', accent: '#3a3128',
    skin: { color: 'accent', glow: 0.4 },
    layers: [{ kind: 'grid', shape: 'archPointed', width: 4.5, height: 10, depth: 0.8, fill: [1, 0.96], colors: ['main'] }], // (a look)
  },
  {
    id: 'f52', name: 'Colunata colada', hint: 'Colunas altas de meia-seção coladas na parede.', level: 'simple', theme: 'masonry', pair: 'c01',
    main: '#ece6d8', accent: '#8a7a64',
    skin: { color: 'accent' },
    layers: [{ kind: 'grid', shape: 'column', width: 3.2, depth: 0.9, fill: [0.5, 1], colors: ['main'] }], // (a look)
  },
  {
    id: 'f53', name: 'Contrafortes', hint: 'Costelas de concreto estreitas, fundas embaixo e finas no topo.', level: 'simple', theme: 'masonry', pair: 'c01',
    main: '#b4b2ac', accent: '#76746f',
    skin: { color: 'accent' },
    layers: [{ kind: 'grid', shape: 'wedge', width: 6, depth: 1.5, fill: [0.25, 1], colors: ['main', ['main', -0.08]], pick: 'cycle' }], // (a look)
  },
  {
    id: 'f54', name: 'Pilares em V', hint: 'Pilares em V na frente de uma parede de vidro azulado.', level: 'medium', theme: 'glass', pair: 'c05',
    main: '#e8ebee', accent: '#5f8fb0',
    skin: { color: 'accent', finish: 'glass' },
    layers: [{ kind: 'bars', layout: 'vee', spacing: 7, width: 0.8, depth: 0.9, colors: ['main'] }], // (a look)
  },
  {
    id: 'f55', name: 'Pórticos de aço', hint: 'Quadros de aço aparentes, com pilares e vigas.', level: 'simple', theme: 'metal', pair: 'c05',
    main: 'primary', accent: '#e4e7ea', profile: 'straight',
    skin: { color: 'accent' },
    layers: [{ kind: 'bars', layout: 'frames', spacing: 7, width: 0.9, depth: 0.7, colors: ['main'] }], // (a look)
  },
]
