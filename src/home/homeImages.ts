// Phase 44, step 3: the pictures of the opening: fictional stadiums made in this builder (photo mode),
// never real stadiums (docs/VISAO.md, docs/HOME.md decision 5). They live with the site (public/home).

import type { MarqueeImage } from './MarqueeHero'

const FOLDER = '/home/'

export const HOME_IMAGES: readonly MarqueeImage[] = [
  { src: 'estadio-01-olympic-day-aerial.webp', alt: 'Estádio Olímpico do modelo pronto, de dia, visto do alto' },
  { src: 'estadio-02-oval-cauldron-sunset-aerial.webp', alt: 'Caldeirão Oval ao pôr do sol, com a cidade ao fundo' },
  { src: 'estadio-03-compact-arena-night-aerial.webp', alt: 'Arena Compacta à noite, com os refletores acesos' },
  { src: 'estadio-04-classic-columns-day-seat.webp', alt: 'Clássico de Colunas visto de uma cadeira, de dia' },
  { src: 'estadio-05-modern-arena-sunset-seat.webp', alt: 'Arena Moderna lotada vista da arquibancada ao pôr do sol' },
  { src: 'estadio-06-desert-day-aerial.webp', alt: 'Estádio do Deserto, de dia, visto do alto' },
  { src: 'estadio-07-cove-night-seat.webp', alt: 'Estádio da Enseada à noite, visto de uma cadeira' },
  { src: 'estadio-08-d-stand-day-aerial.webp', alt: 'Estádio em D, de dia, visto do alto' },
  { src: 'estadio-09-olympic-night-seat.webp', alt: 'Estádio Olímpico à noite, visto da arquibancada' },
  { src: 'estadio-10-cove-sunset-aerial.webp', alt: 'Estádio da Enseada ao pôr do sol, visto do alto' },
  { src: 'estadio-11-oval-cauldron-day-seat.webp', alt: 'Caldeirão Oval lotado, visto de uma cadeira, de dia' },
  { src: 'estadio-12-modern-arena-night-aerial.webp', alt: 'Arena Moderna à noite, com a fachada de LED acesa' },
].map((image) => ({ ...image, src: FOLDER + image.src }))
