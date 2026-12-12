// How far a facade stands out from the wall (phase 29): what goes outside it (LED, sign, themes,
// ramps, towers) starts past that. Pure functions.

import type { StadiumSpec } from '../spec'
import { facadeDesign } from './facades'
import type { FacadeDesign, FacadeLayer, WallProfile } from './types'
import { profileDepth } from './wallProfile'

type Facade = StadiumSpec['facade']

/** The skin of a facade sits this far outside the wall; its pieces stand out from there. */
export const STYLE_OFFSET = 0.04
/** The first five styles (phase 17): their deepest pieces. */
export const STYLE_DEPTH = 0.7

/** The profile of the chosen facade: the one the user picked, or the one of the design. */
export function facadeProfile(facade: Facade): WallProfile {
  return facade?.style === 'catalog' ? (facade.profile ?? facadeDesign(facade.design)?.profile ?? 'straight') : 'straight'
}

const sin = (degrees: number) => Math.abs(Math.sin((degrees * Math.PI) / 180))

/** How far the pieces of a layer stand out from the skin, with pieces `size` times as big. */
export function layerDepth(layer: FacadeLayer, size = 1): number {
  switch (layer.kind) {
    case 'bars':
      // weave and the crossing layouts put one direction over the other.
      return layer.depth * (layer.layout === 'vertical' || layer.layout === 'vee' ? 1 : 2)
    case 'bands':
      return layer.depth + sin(layer.tilt ?? 0) * layer.height * size
    case 'grid': {
      const turn = Math.max(sin(layer.turn ?? 0), sin((layer.turn ?? 0) + (layer.twist ?? 0)), Math.abs(layer.twist ?? 0) > 90 ? 1 : 0)
      return layer.depth + (sin(layer.tilt ?? 0) * (layer.height ?? 0) + turn * layer.width) * size
    }
  }
}

/** How far a design stands out from its wall, without the profile. */
export function designDepth(design: FacadeDesign, size = 1): number {
  return (design.skin.relief?.depth ?? 0) + Math.max(0, ...(design.layers ?? []).map((layer) => layerDepth(layer, size)))
}

/** How far the pieces of a facade stand out from the wall (0 without a facade), without the profile. */
export function facadeDepth(facade: Facade): number {
  if (!facade) return 0
  const design = facade.style === 'catalog' ? facadeDesign(facade.design) : undefined
  return design ? Math.max(STYLE_DEPTH, designDepth(design, facade.size ?? 1)) : STYLE_DEPTH
}

/** How far the whole facade (profile included) reaches past the first five styles, on a wall this tall. */
export function facadeReach(facade: Facade, height: number): number {
  if (facade?.style !== 'catalog') return 0
  // The roof can take the wall above the stand: a little more height than the stand itself.
  return profileDepth(facadeProfile(facade), height * 1.3) + facadeDepth(facade) - STYLE_DEPTH
}
