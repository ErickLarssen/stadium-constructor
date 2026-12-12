// How the five styles of phase 17 look in the gallery (phase 29): stand-ins made with the engines,
// only for the pictures. In the scene those styles are still drawn by core/facadeStyles.ts.

import type { FacadeStyleName } from '../facadeStyles'
import type { FacadeDesign } from './types'

export interface StyleEntry extends FacadeDesign {
  style: 'none' | FacadeStyleName
}

export const STYLE_ENTRIES: readonly StyleEntry[] = [
  { id: 'f01', style: 'none', name: 'Parede pintada', hint: 'A parede de fora na cor primária do clube.', level: 'simple', theme: 'masonry', pair: 'c01', main: 'primary', accent: 'secondary', skin: { color: 'main' } },
  {
    id: 'f02', style: 'concrete', name: 'Concreto aparente', hint: 'Placas de concreto com juntas e marcas das formas.', level: 'simple', theme: 'masonry', pair: 'c01',
    main: '#9c9a94', accent: 'secondary', skin: { color: 'main', paint: { pattern: 'plates', tile: 4, cells: 2, colors: ['main', ['main', 0.1]] } },
  },
  {
    id: 'f03', style: 'metal', name: 'Painéis metálicos', hint: 'Chapas metálicas nervuradas, de cima a baixo.', level: 'simple', theme: 'metal', pair: 'c02',
    main: 'primary', accent: 'secondary', skin: { color: ['main', -0.2] }, layers: [{ kind: 'grid', shape: 'column', width: 0.9, depth: 0.15, fill: [0.7, 1], colors: ['main'] }],
  },
  {
    id: 'f04', style: 'cushions', name: 'Almofadas de membrana', hint: 'Almofadas infladas, translúcidas, em fileiras desencontradas.', level: 'advanced', theme: 'fabric', pair: 'c32',
    main: '#f2f4f7', accent: '#3a3f46', skin: { color: 'accent' }, layers: [{ kind: 'grid', shape: 'dome', width: 3.6, height: 2.4, depth: 0.55, shift: 0.5, colors: ['main'] }],
  },
  {
    id: 'f05', style: 'truss', name: 'Treliça', hint: 'Estrutura de barras em X na frente de uma parede escura.', level: 'medium', theme: 'metal', pair: 'c05',
    main: 'secondary', accent: '#2b2e33', skin: { color: 'accent' },
    layers: [
      { kind: 'bars', layout: 'diamond', spacing: 4.9, width: 0.3, depth: 0.15, colors: ['main'] },
      { kind: 'bars', layout: 'frames', spacing: 4.9, width: 0.35, depth: 0.3, colors: ['main'] },
    ],
  },
  {
    id: 'f06', style: 'glass', name: 'Vidro', hint: 'Pele de vidro com montantes e travessas metálicas.', level: 'medium', theme: 'glass', pair: 'c07',
    main: '#7fb3c4', accent: '#3a3f46', skin: { color: 'main' }, layers: [{ kind: 'bars', layout: 'frames', spacing: 2, width: 0.18, depth: 0.2, colors: ['accent'] }],
  },
]
