// A catalogue facade on a stadium (phase 29): from the row of data to the skin and the pieces.
// Pure functions: the scene (scene/CatalogFacade.tsx) and the pictures of the gallery only draw this.

import { facadeSkin, outlineMiters } from '../facadeSkin'
import type { StadiumSpec } from '../spec'
import { STYLE_OFFSET } from './facadeDepth'
import { facadeDesign } from './facades'
import { buildLayer, type LayerPieces } from './pieces'
import { buildSkinSurface, type SkinSurface } from './relief'
import { skinRuns, type SkinRun } from './skinRun'
import type { Palette } from './tones'
import type { FacadeDesign, FacadeLayer } from './types'

export interface CatalogFacade {
  design: FacadeDesign
  skin: SkinSurface
  layers: { layer: FacadeLayer; pieces: LayerPieces }[]
}

/** Pieces over a skin with relief start at its farthest point, so no fold cuts them. */
function overRelief(runs: readonly SkinRun[], depth: number): readonly SkinRun[] {
  if (depth === 0) return runs
  return runs.map((run) => {
    const miters = outlineMiters(run.normals, run.closed)
    return { ...run, points: run.points.map((p, i) => [p[0] + miters[i][0] * depth, p[1], p[2] + miters[i][2] * depth]) }
  })
}

/** A design over a wall (the whole stadium, or a small flat wall for a picture). */
export function buildDesign(design: FacadeDesign, runs: readonly SkinRun[], size = 1): CatalogFacade {
  const { paint, relief } = design.skin
  const layers = design.layers ?? []
  const over = overRelief(runs, relief?.depth ?? 0)
  return {
    design,
    skin: buildSkinSurface(runs, { relief, tile: paint?.tile, stretch: paint?.stretch, size }),
    layers: layers.map((layer) => ({ layer, pieces: buildLayer(layer, over, size, 1 / layers.length) })),
  }
}

/** The catalogue facade of a stadium, or null when it has another style (or no stands). */
export function buildCatalogFacade(spec: Pick<StadiumSpec, 'tiers' | 'field' | 'layout' | 'roof' | 'facade'> & Partial<Pick<StadiumSpec, 'site'>>): CatalogFacade | null {
  const design = spec.facade?.style === 'catalog' ? facadeDesign(spec.facade.design) : undefined
  if (!design) return null
  const runs = skinRuns(facadeSkin(spec, STYLE_OFFSET))
  return runs.length === 0 ? null : buildDesign(design, runs, spec.facade?.size ?? 1)
}

/** The colors of a design on a stadium: the ones the user picked, or the ones of the design. */
export function facadePalette(design: FacadeDesign, facade: StadiumSpec['facade'], colors: StadiumSpec['meta']['colors']): Palette {
  const own = (tone: FacadeDesign['main']) => (tone === 'primary' || tone === 'secondary' ? colors[tone] : tone)
  return { main: facade?.color ?? own(design.main), accent: facade?.accent ?? own(design.accent), primary: colors.primary, secondary: colors.secondary }
}
