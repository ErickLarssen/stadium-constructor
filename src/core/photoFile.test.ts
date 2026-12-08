import { describe, expect, it } from 'vitest'
import { photoFileName } from './photoFile'

const DAY = new Date(2026, 11, 7)

describe('photoFileName', () => {
  it('stadium name without accents or spaces, and the date', () => {
    expect(photoFileName('Estádio das Dunas', DAY)).toBe('estadio-das-dunas-2026-12-07.png')
    expect(photoFileName('  Arena  "Maré" / Verde!! ', DAY)).toBe('arena-mare-verde-2026-12-07.png')
  })

  it('a name with nothing usable becomes "estadio"', () => {
    expect(photoFileName('', DAY)).toBe('estadio-2026-12-07.png')
    expect(photoFileName('★★★', DAY)).toBe('estadio-2026-12-07.png')
  })

  it('a very long name is cut, never ending in a dash', () => {
    const name = photoFileName('a'.repeat(59) + ' bcd', DAY)
    expect(name).toBe('a'.repeat(59) + '-2026-12-07.png')
  })
})
