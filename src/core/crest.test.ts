import { describe, expect, it } from 'vitest'
import { specFromLinkData, specToLinkData } from '../persistence/shareLink'
import {
  buildCrest,
  CENTER_CREST_MARGIN,
  centerCrestSize,
  crestReach,
  cleanInitials,
  clipConvex,
  type Crest,
  CREST_DARK,
  crestColors,
  crestOutline,
  type CrestPattern,
  type CrestShapeName,
  type CrestSymbol,
  defaultCrest,
  initialsOf,
  insideConvex,
  type Point,
  symbolPieces,
  textBox,
} from './crest'
import { CENTER_CIRCLE_RADIUS, LINE_WIDTH } from './constants'
import { createDefaultSpec, stadiumSpecSchema, type StadiumSpec } from './spec'
import { createLargeStadiumSpec } from './testStadiums'

const SHAPES: CrestShapeName[] = ['shield', 'round', 'triangle', 'diamond', 'square']
const PATTERNS: CrestPattern[] = ['plain', 'stripes', 'halves', 'diagonal', 'cross']
const SYMBOLS: CrestSymbol[] = ['none', 'star', 'ball', 'crown', 'bolt', 'anchor', 'bird']

function crest(changes: Partial<Crest> = {}): Crest {
  return { shape: 'shield', pattern: 'plain', initials: 'ECE', symbol: 'none', ...changes }
}

function throughLink(spec: StadiumSpec): StadiumSpec | null {
  const result = specFromLinkData(specToLinkData(spec))
  return result.ok ? result.spec : null
}

/** Whether a polygon turns the same way at every corner (convex). */
function isConvex(points: readonly Point[]): boolean {
  let sign = 0
  for (let i = 0; i < points.length; i++) {
    const [ax, ay] = points[i]
    const [bx, by] = points[(i + 1) % points.length]
    const [cx, cy] = points[(i + 2) % points.length]
    const turn = (bx - ax) * (cy - by) - (by - ay) * (cx - bx)
    if (Math.abs(turn) < 1e-12) continue
    if (sign === 0) sign = Math.sign(turn)
    else if (Math.sign(turn) !== sign) return false
  }
  return true
}

describe('outlines', () => {
  for (const shape of SHAPES) {
    it(`${shape}: convex and inside the 1 × 1 frame`, () => {
      const outline = crestOutline(shape)
      expect(outline.length).toBeGreaterThanOrEqual(3)
      expect(isConvex(outline)).toBe(true)
      for (const [x, y] of outline) {
        expect(x).toBeGreaterThanOrEqual(0)
        expect(x).toBeLessThanOrEqual(1)
        expect(y).toBeGreaterThanOrEqual(0)
        expect(y).toBeLessThanOrEqual(1)
      }
    })
  }

  it('the classic shield ends in a point at the bottom middle', () => {
    const outline = crestOutline('shield')
    const lowest = outline.reduce((a, b) => (b[1] > a[1] ? b : a))
    expect(lowest[0]).toBeCloseTo(0.5)
    expect(lowest[1]).toBeCloseTo(0.97)
  })
})

describe('pattern', () => {
  for (const shape of SHAPES) {
    it(`${shape}: every pattern stays inside the outline`, () => {
      const outline = crestOutline(shape)
      for (const pattern of PATTERNS) {
        const drawing = buildCrest(crest({ shape, pattern, initials: '', symbol: 'none' }))
        if (pattern === 'plain') expect(drawing.pieces).toEqual([])
        else expect(drawing.pieces.length).toBeGreaterThan(0)
        for (const piece of drawing.pieces) {
          expect(piece.color).toBe(1)
          for (const point of piece.points) expect(insideConvex(point, outline)).toBe(true)
        }
      }
    })
  }

  it('cutting a convex polygon by another keeps only the shared part', () => {
    const square: Point[] = [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]
    const right: Point[] = [
      [0.5, -1],
      [2, -1],
      [2, 2],
      [0.5, 2],
    ]
    const cut = clipConvex(right, square)
    const xs = cut.map(([x]) => x)
    expect(Math.min(...xs)).toBeCloseTo(0.5)
    expect(Math.max(...xs)).toBeCloseTo(1)
    expect(clipConvex(right.map(([x, y]) => [x + 5, y] as Point), square)).toEqual([])
  })
})

describe('symbol and initials', () => {
  for (const shape of SHAPES) {
    it(`${shape}: symbol and initials (1 to 4 characters) fit inside the outline`, () => {
      const outline = crestOutline(shape)
      for (const symbol of SYMBOLS) {
        for (const initials of ['', 'A', 'SC', 'ECE', 'AB12']) {
          const drawing = buildCrest(crest({ shape, symbol, initials }))
          for (const piece of drawing.pieces) for (const point of piece.points) expect(insideConvex(point, outline)).toBe(true)
          if (initials === '') expect(drawing.text).toBeNull()
          else {
            const [left, top, right, bottom] = textBox(drawing.text!)
            for (const corner of [
              [left, top],
              [right, top],
              [right, bottom],
              [left, bottom],
            ] as Point[]) {
              expect(insideConvex(corner, outline)).toBe(true)
            }
            // Below the symbol, not on it.
            const symbolBottom = Math.max(...drawing.pieces.filter((p) => p.color !== 1).flatMap((p) => p.points.map(([, y]) => y)), -Infinity)
            if (symbol !== 'none') expect(top).toBeGreaterThan(symbolBottom - 1e-9)
          }
        }
      }
    })
  }

  it('every symbol piece is convex; the symmetric symbols are mirror images left to right', () => {
    for (const symbol of SYMBOLS) for (const piece of symbolPieces(symbol)) expect(isConvex(piece.points)).toBe(true)
    const key = (points: Point[][]) =>
      points
        .flat()
        .map(([x, y]) => `${x.toFixed(4)} ${y.toFixed(4)}`)
        .sort()
    for (const symbol of ['star', 'ball', 'crown', 'anchor', 'bird'] as CrestSymbol[]) {
      const pieces = symbolPieces(symbol).map((p) => p.points)
      const mirrored = pieces.map((points) => points.map(([x, y]) => [Math.abs(x) < 1e-12 ? 0 : -x, y] as Point))
      expect(key(mirrored)).toEqual(key(pieces.map((points) => points.map(([x, y]) => [Math.abs(x) < 1e-12 ? 0 : x, y] as Point))))
    }
  })

  it('initials from a name: first letters, skipping small words and accents, at most 3', () => {
    expect(initialsOf('Esporte Clube Exemplo')).toBe('ECE')
    expect(initialsOf('São Paulo de Futebol Clube')).toBe('SPFC'.slice(0, 3))
    expect(initialsOf('  ')).toBe('')
    expect(defaultCrest('Atlético Mineiro')).toEqual({ shape: 'shield', pattern: 'plain', initials: 'AM', symbol: 'none' })
  })

  it('colors: its own, or the club colors and a dark one', () => {
    const club = createDefaultSpec().meta.colors
    expect(crestColors(crest(), club)).toEqual([club.primary, club.secondary, CREST_DARK])
    expect(crestColors(crest({ colors: ['#111111', '#222222', '#333333'] }), club)).toEqual(['#111111', '#222222', '#333333'])
  })
})

describe('in the stadium file', () => {
  const withCrest = (changes: Partial<Crest> = {}): StadiumSpec => ({ ...createLargeStadiumSpec(), crest: crest(changes) })
  const messages = (spec: StadiumSpec) => {
    const result = stadiumSpecSchema.safeParse(spec)
    return result.success ? [] : result.error.issues.map((issue) => issue.message)
  }

  it('old stadiums and links (no crest) open unchanged', () => {
    for (const spec of [createDefaultSpec(), createLargeStadiumSpec()]) {
      expect(messages(spec)).toEqual([])
      expect(throughLink(spec)).toEqual(spec)
    }
  })

  it('initials: up to 4 capital letters or digits, without accents (message in Portuguese)', () => {
    const message = 'As iniciais do escudo devem ter até 4 letras maiúsculas ou números, sem acentos.'
    expect(messages(withCrest({ initials: '' }))).toEqual([])
    expect(messages(withCrest({ initials: 'AB12' }))).toEqual([])
    expect(messages(withCrest({ initials: 'ABCDE' }))).toEqual([message])
    expect(messages(withCrest({ initials: 'abc' }))).toEqual([message])
    expect(messages(withCrest({ initials: 'SÃO' }))).toEqual([message])
    expect(messages(withCrest({ colors: ['#111111', '#222222', 'red'] as Crest['colors'] })).length).toBe(1)
  })

  it('a full crest goes through the link and makes it only a little longer', () => {
    const spec = withCrest({ shape: 'diamond', pattern: 'diagonal', colors: ['#123456', '#abcdef', '#fedcba'], initials: 'AB12', symbol: 'anchor' })
    expect(throughLink(spec)).toEqual(spec)
    const growth = specToLinkData(spec).length - specToLinkData(createLargeStadiumSpec()).length
    expect(growth).toBeLessThan(150)
  })
})

describe('typing the initials', () => {
  it('accents out, capitals, letters and digits only, at most 4', () => {
    expect(cleanInitials('são')).toBe('SAO')
    expect(cleanInitials('a.b-c d')).toBe('ABCD')
    expect(cleanInitials('fc 1910')).toBe('FC19')
    expect(cleanInitials('ÇÃÕ')).toBe('CAO')
    expect(cleanInitials('!!')).toBe('')
  })
})

describe('painted in the center circle', () => {
  it('every shape fits inside the circle line, with the margin, and is not tiny', () => {
    for (const shape of SHAPES) {
      const size = centerCrestSize(shape)
      const farthest = crestReach(shape) * size
      expect(farthest).toBeCloseTo(CENTER_CIRCLE_RADIUS - LINE_WIDTH / 2 - CENTER_CREST_MARGIN)
      for (const [x, y] of crestOutline(shape)) expect(Math.hypot((x - 0.5) * size, (y - 0.5) * size)).toBeLessThanOrEqual(CENTER_CIRCLE_RADIUS - LINE_WIDTH / 2)
      expect(size).toBeGreaterThan(12)
    }
  })

  it('a flag in the crest block; old crests without it are valid', () => {
    const base = createLargeStadiumSpec()
    expect(stadiumSpecSchema.safeParse({ ...base, crest: crest() }).success).toBe(true)
    expect(stadiumSpecSchema.safeParse({ ...base, crest: crest({ centerCircle: true }) }).success).toBe(true)
  })
})
