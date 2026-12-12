// Facades of the catalogue (phase 29): bars, folds and plants. One row of data each, listed in
// docs/CATALOGO.md; the meaning of every field is in types.ts. Sizes are a look, not a norm.

import type { FacadeDesign } from './types'

export const FOLDED_FACADES: readonly FacadeDesign[] = [
  {
    id: 'f25', name: 'Losangos de aço', hint: 'Malha de barras de aço cruzadas em dois sentidos.', level: 'medium', theme: 'metal', pair: 'c32',
    main: '#aeb4ba', accent: '#2f353c',
    skin: { color: 'accent', glow: 0.3 },
    layers: [{ kind: 'bars', layout: 'diamond', spacing: 3.2, width: 0.4, depth: 0.35, colors: ['main'] }], // (a look)
  },
  {
    id: 'f26', name: 'Trama de cesto', hint: 'Fitas largas passando por cima e por baixo, em duas cores.', level: 'medium', theme: 'graphic', pair: 'c42',
    main: '#c9a36b', accent: '#7a5530',
    skin: { color: ['accent', -0.5] },
    layers: [{ kind: 'bars', layout: 'weave', spacing: 3, width: 2.3, depth: 0.35, colors: ['main', 'accent'], pick: 'checker' }], // width = 80% of spacing (a look)
  },
  {
    id: 'f27', name: 'Cordas tensas', hint: 'Cabos finos que sobem cruzados da base ao topo.', level: 'medium', theme: 'metal', pair: 'c19',
    main: '#e8e4da', accent: '#34404c',
    profile: 'taper',
    skin: { color: 'accent' },
    layers: [{ kind: 'bars', layout: 'ropes', spacing: 2.4, width: 0.25, depth: 0.3, colors: ['main'] }], // (a look)
  },
  {
    id: 'f28', name: 'Galhos', hint: 'Pilares que se abrem em galhos sobre vidro claro.', level: 'advanced', theme: 'nature', pair: 'c44',
    main: '#6b4a2f', accent: '#cfe6dc',
    skin: { color: 'accent', finish: 'glass' },
    layers: [{ kind: 'bars', layout: 'branches', spacing: 6, width: 0.7, depth: 0.5, colors: ['main', ['main', -0.2]], pick: 'random', variation: 0.1 }], // (a look)
  },
  {
    id: 'f29', name: 'Teia', hint: 'Fios radiais cortados por anéis, como uma teia.', level: 'medium', theme: 'graphic', pair: 'c20',
    main: '#f1f1ee', accent: '#2a2f3a',
    skin: { color: 'accent', glow: 0.4 },
    layers: [{ kind: 'bars', layout: 'web', spacing: 4.5, width: 0.3, depth: 0.4, colors: ['main'], glow: 0.5 }], // (a look)
  },
  {
    id: 'f38', name: 'Pregas de lona', hint: 'Tecido plissado em zigue-zague, com pregas que trocam de lado a cada andar.', level: 'advanced', theme: 'fabric', pair: 'c39',
    main: '#e9e3d4', accent: '#8a8f94',
    profile: 'flare',
    skin: { color: 'main', relief: { form: 'zigzag', size: 5, depth: 1.2 } }, // (a look)
  },
  {
    id: 'f40', name: 'Ondas do mar', hint: 'Ondas horizontais em relevo, em tons de azul.', level: 'medium', theme: 'graphic', pair: 'c15',
    main: '#3f86a6', accent: '#d7eef2',
    skin: { color: 'main', finish: 'satin', relief: { form: 'wave', size: 3, depth: 0.8 } }, // (a look)
  },
  {
    id: 'f41', name: 'Cortina', hint: 'Ondas verticais suaves, como uma cortina pesada.', level: 'medium', theme: 'fabric', pair: 'c14',
    main: '#8c3b4a', accent: '#e8d8c8',
    profile: 'belly',
    skin: { color: 'main', relief: { form: 'curtain', size: 2.2, depth: 0.55 } }, // (a look)
  },
  {
    id: 'f42', name: 'Bandeira ao vento', hint: 'Faixas largas nas duas cores do clube, onduladas.', level: 'medium', theme: 'fabric', pair: 'c24',
    main: 'primary', accent: 'secondary',
    skin: {
      color: 'main',
      paint: { pattern: 'stripes', tile: 16, cells: 2, colors: ['primary', 'secondary'], stretch: true },
      relief: { form: 'dune', size: 16, depth: 1.5 }, // (a look)
    },
  },
  {
    id: 'f43', name: 'Sanfona', hint: 'Pregas retas, afiadas e regulares.', level: 'simple', theme: 'metal', pair: 'c09',
    main: '#b7bec4', accent: '#4c555e',
    skin: { color: 'main', finish: 'satin', relief: { form: 'pleat', size: 2.4, depth: 1.1 } }, // (a look)
  },
  {
    id: 'f44', name: 'Dunas', hint: 'Camadas de areia em curvas inclinadas.', level: 'medium', theme: 'nature', pair: 'c17',
    main: '#d9bd8a', accent: '#b88f55',
    skin: {
      color: 'main',
      paint: { pattern: 'stripes', tile: 14, cells: 5, colors: ['#e3cc9c', '#c9a46a', '#d8b57e'], stretch: true },
      relief: { form: 'dune', size: 7, depth: 0.8 }, // (a look)
    },
  },
  {
    id: 'f56', name: 'Jardim vertical', hint: 'Placas de plantas em vários tons de verde.', level: 'medium', theme: 'nature', pair: 'c12',
    main: '#4f8a3c', accent: '#8bbf55',
    skin: { color: '#24361f' },
    layers: [{ kind: 'grid', shape: 'bush', width: 2.2, height: 2, depth: 0.6, fill: [1, 1], jitter: 0.3, colors: ['main', 'accent', '#2f6b3a', '#6aa84f'], pick: 'random', variation: 0.2 }], // (a look)
  },
  {
    id: 'f57', name: 'Painéis solares', hint: 'Placas escuras inclinadas para o sol.', level: 'advanced', theme: 'glass', pair: 'c08',
    main: '#1c2a4a', accent: '#3e5a8c',
    skin: { color: '#23272e', finish: 'satin' },
    layers: [{ kind: 'grid', shape: 'box', width: 2.4, height: 1.6, depth: 0.25, fill: [0.94, 0.9], tilt: 15, colors: ['main', ['main', 0.08]], pick: 'checker' }], // (a look)
  },
  {
    id: 'f59', name: 'Contêineres', hint: 'Caixas de carga coloridas empilhadas.', level: 'medium', theme: 'metal', pair: 'c05',
    main: 'primary', accent: 'secondary',
    skin: { color: '#2b2e33' },
    layers: [{ kind: 'grid', shape: 'box', width: 6, height: 2.6, depth: 0.8, fill: [0.98, 0.96], shift: 0.5, colors: ['primary', 'secondary', '#c8d0d6', '#b5483a', '#3f6f8f'], pick: 'random', variation: 0.1 }], // (a look)
  },
  {
    id: 'f60', name: 'Casca de navio', hint: 'Chapas de madeira sobrepostas, como um casco.', level: 'advanced', theme: 'masonry', pair: 'c11',
    main: '#8a5a33', accent: '#c79a64',
    profile: 'belly',
    skin: {
      color: 'main',
      paint: { pattern: 'stripes', tile: 9, cells: 4, colors: ['main', ['main', -0.15], 'accent', ['main', 0.1]] },
      relief: { form: 'hull', size: 2.4, depth: 0.9 }, // (a look)
    },
  },
]
