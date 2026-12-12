// The bars over a catalogue roof (phase 30, step 4; engines "mesh" and "weave"): they lie on the
// surface and follow it.
//
//   triangles  /\/\/\     hex  honeycomb     cross  two families of bars     nest  the same, each bar
//              \/\/\/          cells                crossing (or ribbons)          at its own angle
//
// triangles and hex share the cells of the surface, sheet by sheet. cross and nest run around the whole
// stadium without minding where one sheet ends. Pure functions: no React, no three.js.

import type { Vec3 } from '../meshBuilder'
import { hash } from './hash'
import type { LayerPieces } from './pieces'
import { BarWriter, inRingOrder, type RoofSheet, roofSheets, type RoofSpec } from './roofSheets'
import { bayCount, facetGrid, rowCount, surfaceHeight } from './roofSurface'
import { roofLook } from './roofs'
import type { RoofBars, RoofDesign } from './roofTypes'

/** Longest piece of a bar, so it follows the curve of the corners and of the surface. */
const STEP = 5

/** The place of the sheet on its surface. `u` counts bays, like in roofSurface.ts. */
function onSurface(design: RoofDesign, sheet: RoofSheet, lift: number) {
  const { surface } = design
  const bays = bayCount(sheet.path, sheet.line, surface.bay ?? 10)
  const rows = rowCount(surface, sheet.line.back - sheet.line.dFront)
  const base = surface.form === 'slab' ? (surface.thickness ?? 0.3) : 0
  return { bays, rows, at: (f: number, v: number): Vec3 => sheet.at(f, v, base + surfaceHeight(surface, f * bays, v, rows) + lift) }
}

function triangles(out: BarWriter, layer: RoofBars, design: RoofDesign, sheet: RoofSheet) {
  const { bays, rows, at } = onSurface(design, sheet, 0)
  for (const [[u0, v0], [u1, v1]] of facetGrid(bays, rows).edges) out.bar(at(u0 / bays, v0), at(u1 / bays, v1), layer.width, layer.height)
}

function hex(out: BarWriter, layer: RoofBars, design: RoofDesign, sheet: RoofSheet) {
  const { bays, rows, at } = onSurface(design, sheet, 0)
  // Zigzag lines, and the straight sides between the peaks of one and the valleys of the next. In units
  // of one side of a cell: a zigzag every 1.5, half a side tall.
  const tall = rows * 1.5 + 0.5
  const point = (k: number, m: number) => at(m / (2 * bays), (k * 1.5 + ((m + k) % 2 === 0 ? 0 : 0.5)) / tall)
  for (let k = 0; k <= rows; k++) {
    for (let m = 0; m <= 2 * bays; m++) {
      if (m > 0) out.bar(point(k, m - 1), point(k, m), layer.width, layer.height)
      if (k < rows && (m + k) % 2 === 1) out.bar(point(k, m), point(k + 1, m), layer.width, layer.height)
    }
  }
}

/** Bars from the back wall to the front edge, moving sideways on the way, in two directions. */
function crossing(out: BarWriter, layer: RoofBars, design: RoofDesign, sheets: readonly RoofSheet[]) {
  const ring = inRingOrder(sheets)
  // Where each sheet starts along the middle of the roof (the mean of its back and its front).
  const lengths = ring.map((sheet) => (sheet.backLength + sheet.frontLength) / 2)
  const starts = lengths.map((_, i) => lengths.slice(0, i).reduce((sum, l) => sum + l, 0))
  const total = lengths.reduce((sum, l) => sum + l, 0)
  const spacing = layer.spacing ?? 8
  const count = Math.max(2, Math.round(total / spacing))
  const nest = layer.pattern === 'nest'
  const colors = layer.colors.length
  for (const side of [1, -1]) {
    // One family lies over the other.
    const places = ring.map((sheet) => onSurface(design, sheet, side === 1 ? layer.height * 0.45 : layer.height * 1.1))
    for (let k = 0; k < count; k++) {
      const from = ((k + (nest ? hash(k, side, 41) * 0.9 : 0)) / count) * total
      const reach = side * (layer.reach ?? 2) * spacing * (nest ? 0.35 + 1.3 * hash(k, side, 43) : 1)
      const tone = layer.pick === 'random' ? Math.min(colors - 1, Math.floor(hash(k, side, 47) * colors)) : colors > 1 && side === -1 ? 1 : 0
      const shade = 1 + (hash(k, side, 53) - 0.5) * 2 * (layer.variation ?? 0)
      // Cut where it goes from one sheet to the next: two sheets apart are not bridged.
      const cuts = [0, 1]
      starts.forEach((start) => {
        for (const turn of [-1, 0, 1]) {
          const v = (start + turn * total - from) / reach
          if (v > 1e-6 && v < 1 - 1e-6) cuts.push(v)
        }
      })
      cuts.sort((a, b) => a - b)
      for (let c = 1; c < cuts.length; c++) {
        const [v0, v1] = [cuts[c - 1], cuts[c]]
        if (v1 - v0 < 1e-6) continue
        const middle = (((from + reach * ((v0 + v1) / 2)) % total) + total) % total
        let i = starts.length - 1
        while (starts[i] > middle) i--
        // The same turn around the stadium for the whole piece.
        const turn = from + reach * ((v0 + v1) / 2) - middle
        const at = (v: number) => places[i].at(Math.min(1, Math.max(0, (from + reach * v - turn - starts[i]) / lengths[i])), v)
        const depth = ring[i].line.back - ring[i].line.dFront
        const steps = Math.max(1, Math.ceil((Math.hypot(depth, reach) * (v1 - v0)) / STEP))
        out.line(Array.from({ length: steps + 1 }, (_, s) => at(v0 + ((v1 - v0) * s) / steps)), layer.width, layer.height, tone, shade)
      }
    }
  }
}

/** Every layer of bars of the roof of a stadium (empty without a catalogue roof that has them). */
export function buildRoofBars(spec: RoofSpec): { layer: RoofBars; pieces: LayerPieces }[] {
  const design = roofLook(spec.roof)
  if (typeof design === 'string' || !design.bars) return []
  const sheets = roofSheets(spec)
  return design.bars.map((layer) => {
    const out = new BarWriter()
    if (layer.pattern === 'triangles') sheets.forEach((sheet) => triangles(out, layer, design, sheet))
    else if (layer.pattern === 'hex') sheets.forEach((sheet) => hex(out, layer, design, sheet))
    else if (sheets.length > 0) crossing(out, layer, design, sheets)
    return { layer, pieces: out.build('beam') }
  })
}
