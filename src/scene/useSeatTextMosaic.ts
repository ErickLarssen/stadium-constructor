// The seat text of one section (phase 27, step 3): the letters drawn on a canvas with the system font
// (no font download), turned into a picture the seats take their colors from (like the crest mosaic).
import { useMemo } from 'react'
import { CREST_DARK } from '../core/crest'
import type { MosaicFrame, MosaicPicture } from '../core/crestMosaic'
import { seatTextFrame, seatTextMaxWidth } from '../core/seatText'
import { type PlanLayout, sectionPlan } from '../core/sectionPlan'
import type { SectionPlacement, StadiumSpec } from '../core/spec'
import type { ResolvedTier } from '../core/tierLayout'
import { useStadiumStore } from '../store/useStadiumStore'

/** Height of the letters in the picture, in pixels (more than enough: a seat is one "pixel" of the text). */
const TEXT_PICTURE_HEIGHT = 96
/** Room above and below the letters, as a share of the picture height. */
const TEXT_PAD = 0.12
/** Dark outline around the letters, as a share of the picture height (keeps them apart from seats of their color). */
const TEXT_OUTLINE = 0.08

export function useSeatTextMosaic(
  tier: ResolvedTier,
  placement: SectionPlacement,
  layout: PlanLayout,
  field: StadiumSpec['field'],
): { frame: MosaicFrame; picture: MosaicPicture } | undefined {
  const seatText = useStadiumStore((state) => state.spec.seatText)
  const secondary = useStadiumStore((state) => state.spec.meta.colors.secondary)
  const here = seatText !== undefined && placement.kind === 'side' && placement.side === seatText.side && tier.level === seatText.tier
  const text = here ? seatText.text.trim() : ''
  const color = seatText?.color ?? secondary
  return useMemo(() => {
    if (!text) return undefined
    const canvas = document.createElement('canvas')
    const ctx = canvas.getContext('2d', { willReadFrequently: true })
    if (!ctx) return undefined
    const height = TEXT_PICTURE_HEIGHT
    const font = `bold ${Math.round(height * (1 - 2 * TEXT_PAD))}px system-ui, sans-serif`
    ctx.font = font
    const width = Math.ceil(ctx.measureText(text).width + height * 2 * TEXT_OUTLINE)
    canvas.width = width
    canvas.height = height
    // Resizing the canvas resets its state.
    ctx.font = font
    ctx.textAlign = 'center'
    ctx.textBaseline = 'middle'
    ctx.lineJoin = 'round'
    ctx.lineWidth = height * TEXT_OUTLINE * 2
    ctx.strokeStyle = CREST_DARK
    ctx.strokeText(text, width / 2, height / 2)
    ctx.fillStyle = color
    ctx.fillText(text, width / 2, height / 2)
    const frame = seatTextFrame(tier, width / height, seatTextMaxWidth(tier, sectionPlan(placement, layout, field)))
    if (!frame) return undefined
    const pixels = ctx.getImageData(0, 0, width, height)
    return { frame, picture: { width: pixels.width, height: pixels.height, data: pixels.data } }
  }, [text, color, tier, placement, layout, field])
}
