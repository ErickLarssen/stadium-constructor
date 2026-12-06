// The crest drawn as an SVG, from the same flat pieces every other place uses (core/crest.ts).
// The initials use the browser's own bold sans-serif font.

import { useMemo } from 'react'
import { buildCrest, type Crest, type Point } from '../core/crest'

interface CrestPreviewProps {
  crest: Crest
  /** Background, pattern and details (crestColors). */
  colors: readonly [string, string, string]
  size: number
  title?: string
  /** The user's own image (data URL): shown instead of the drawn crest. */
  image?: string | null
}

const points = (list: readonly Point[]) => list.map(([x, y]) => `${(x * 100).toFixed(2)},${(y * 100).toFixed(2)}`).join(' ')

export default function CrestPreview({ crest, colors, size, title, image }: CrestPreviewProps) {
  const drawing = useMemo(() => buildCrest(crest), [crest])
  if (image) {
    return (
      <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? 'Imagem própria do escudo'}>
        <image href={image} x={0} y={0} width={100} height={100} preserveAspectRatio="xMidYMid meet" />
      </svg>
    )
  }
  return (
    <svg width={size} height={size} viewBox="0 0 100 100" role="img" aria-label={title ?? 'Escudo do clube'}>
      <polygon points={points(drawing.outline)} fill={colors[0]} />
      {drawing.pieces.map((piece, i) => (
        <polygon key={i} points={points(piece.points)} fill={colors[piece.color]} />
      ))}
      {drawing.text && (
        <text
          x={drawing.text.x * 100}
          y={drawing.text.y * 100}
          fontSize={drawing.text.size * 100}
          fontFamily="system-ui, Arial, sans-serif"
          fontWeight="bold"
          textAnchor="middle"
          dominantBaseline="central"
          fill={colors[drawing.text.color]}
        >
          {drawing.text.value}
        </text>
      )}
      <polygon
        points={points(drawing.outline)}
        fill="none"
        stroke={colors[drawing.border.color]}
        strokeWidth={drawing.border.width * 100}
        strokeLinejoin="round"
      />
    </svg>
  )
}
