// Facades of the catalogue (phase 29): drawings and cut-outs on the skin. One row of data each, listed in
// docs/CATALOGO.md; the meaning of every field is in types.ts. Sizes are a look, not a norm.

import type { FacadeDesign } from './types'

export const DRAWN_FACADES: readonly FacadeDesign[] = [
  {
    id: 'f08', name: 'Tijolo rendilhado', hint: 'Tijolos com vazados em xadrez que deixam a luz passar.', level: 'medium', theme: 'masonry', pair: 'c03',
    main: '#c8895a', accent: '#ffcf8a',
    skin: { color: 'main', glow: 0.8, paint: { pattern: 'brickLace', tile: 9, cells: 5, colors: ['#e2c9a4', 'main', ['main', -0.12], ['main', 0.1]], amount: 0.45 } },
  },
  {
    id: 'f18', name: 'Pixels', hint: 'Quadrados nas cores do clube, densos embaixo e ralos no alto.', level: 'medium', theme: 'graphic', pair: 'c01',
    main: 'primary', accent: 'secondary', profile: 'straight',
    // (a look) stretched over the wall, cells almost square on a 24 m copy
    skin: { color: '#20252b', paint: { pattern: 'pixels', tile: 24, cells: 20, colors: [['main', -0.75], 'main', 'accent', ['main', 0.3]], amount: 0.5, stretch: true } },
  },
  {
    id: 'f19', name: 'Degradê de placas', hint: 'Placas do tom escuro embaixo ao claro em cima.', level: 'medium', theme: 'graphic', pair: 'c02',
    main: 'primary', accent: 'secondary', profile: 'flare',
    skin: { color: 'main', finish: 'satin', paint: { pattern: 'plates', tile: 24, cells: 14, colors: [['main', -0.6], ['main', -0.2], 'main', 'accent', ['accent', 0.45]], amount: 0.7, stretch: true } },
  },
  {
    id: 'f20', name: 'Camuflagem', hint: 'Manchas grandes de três tons nas cores do clube.', level: 'medium', theme: 'graphic', pair: 'c02',
    main: 'primary', accent: 'secondary', profile: 'belly',
    skin: { color: 'main', paint: { pattern: 'camo', tile: 22, cells: 4, colors: [['main', -0.45], 'main', 'accent'] } },
  },
  {
    id: 'f21', name: 'Mosaico de barro', hint: 'Tons de terra com janelas irregulares acesas à noite.', level: 'advanced', theme: 'masonry', pair: 'c35',
    main: '#a8704a', accent: '#ffb860', profile: 'taper',
    skin: { color: 'main', glow: 0.85, paint: { pattern: 'clay', tile: 12, cells: 6, colors: [['main', -0.55], 'main', ['main', 0.15], ['main', -0.2], '#c99a6a'], amount: 1 } },
  },
  {
    id: 'f22', name: 'Azulejo geométrico', hint: 'Azulejos pintados com a mesma figura repetida.', level: 'medium', theme: 'graphic', pair: 'c03',
    main: '#2f5f9e', accent: '#f1ece0',
    skin: { color: 'accent', paint: { pattern: 'tiles', tile: 20, cells: 6, colors: ['accent', 'main', ['main', -0.3]] } },
    layers: [{ kind: 'bands', spacing: 12, height: 0.5, depth: 0.3, colors: ['main'] }],
  },
  {
    id: 'f23', name: 'Vitral', hint: 'Vidros coloridos com moldura escura, acesos à noite.', level: 'advanced', theme: 'glass', pair: 'c33',
    main: '#c0392b', accent: '#2f6fbf', profile: 'straight',
    skin: { color: '#1f1b20', finish: 'satin', glow: 0.95, paint: { pattern: 'stained', tile: 24, cells: 6, colors: ['#1f1b20', 'main', 'accent', '#e0a526', '#2f9e6b'] } },
  },
  {
    id: 'f31', name: 'Células', hint: 'Casca com recortes de células irregulares que brilham.', level: 'advanced', theme: 'light', pair: 'c34',
    main: '#d7dde2', accent: '#9fe3ff', profile: 'belly',
    skin: { color: 'main', finish: 'satin', glow: 1, paint: { pattern: 'cells', tile: 24, cells: 8, colors: ['main'], amount: 0.55 } },
  },
  {
    id: 'f32', name: 'Chapa perfurada', hint: 'Furos redondos que crescem de baixo para cima.', level: 'medium', theme: 'metal', pair: 'c06',
    main: '#8f98a1', accent: '#fff0c8', profile: 'flare',
    skin: { color: 'main', finish: 'satin', glow: 0.8, paint: { pattern: 'dots', tile: 24, cells: 16, colors: ['main'], amount: 0.85, stretch: true } },
  },
  {
    id: 'f33', name: 'Folhagem recortada', hint: 'Recortes em forma de folhas com a nervura no meio.', level: 'medium', theme: 'nature', pair: 'c12',
    main: '#3f6b45', accent: '#d9f2a6', profile: 'waist',
    skin: { color: 'main', glow: 0.75, paint: { pattern: 'leaves', tile: 24, cells: 8, colors: ['main'], amount: 0.75 } },
  },
  {
    id: 'f34', name: 'Renda', hint: 'Flores e arcos recortados que se repetem como uma renda.', level: 'advanced', theme: 'masonry', pair: 'c17',
    main: '#efe6d6', accent: '#ffc98a',
    skin: { color: 'main', glow: 0.7, paint: { pattern: 'lace', tile: 16, cells: 4, colors: ['main'], amount: 0.5 } },
  },
  {
    id: 'f35', name: 'Constelação', hint: 'Pontos de luz espalhados em céu escuro, acesos à noite.', level: 'advanced', theme: 'light', pair: 'c04',
    main: '#2c3a6e', accent: '#fff4c2', profile: 'straight',
    skin: { color: 'main', glow: 1, paint: { pattern: 'stars', tile: 24, cells: 5, colors: ['main'], amount: 1 } },
  },
  {
    id: 'f36', name: 'Chuva', hint: 'Riscos verticais de comprimentos diferentes que deixam passar luz.', level: 'medium', theme: 'light', pair: 'c14',
    main: '#4b5a6a', accent: '#bfe6ff', profile: 'taper',
    skin: { color: 'main', finish: 'satin', glow: 0.7, paint: { pattern: 'rain', tile: 24, cells: 8, colors: ['main'], amount: 0.6 } },
  },
  {
    id: 'f37', name: 'Código de barras', hint: 'Fendas verticais de larguras variadas.', level: 'medium', theme: 'graphic', pair: 'c01',
    main: '#f0f0ee', accent: '#ff8a3d', profile: 'flare',
    skin: { color: 'main', glow: 0.9, paint: { pattern: 'barcode', tile: 24, cells: 6, colors: ['main'], amount: 0.5 } },
  },
  {
    id: 'f58', name: 'Pedra bruta', hint: 'Blocos de pedra de tamanhos diferentes.', level: 'simple', theme: 'masonry', pair: 'c03',
    main: '#8a8780', accent: '#4a4843', profile: 'taper',
    skin: { color: 'main', paint: { pattern: 'stone', tile: 8, cells: 5, colors: ['accent', 'main', ['main', 0.12], ['main', -0.12], '#a39a8a'] } },
  },
]
