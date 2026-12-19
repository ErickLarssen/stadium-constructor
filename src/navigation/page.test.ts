import { describe, expect, it } from 'vitest'
import { builderAddress, BUILDER_PATH, choosePage } from './page'

const at = (pathname: string, hash = '', search = '') => ({ pathname, search, hash })

describe('choosePage', () => {
  it('the root is the home, and so is an unknown path', () => {
    expect(choosePage(at('/'))).toBe('home')
    expect(choosePage(at('/qualquer/coisa'))).toBe('home')
    expect(choosePage(at(''))).toBe('home')
  })

  it('"/construtor" is the builder, with or without a trailing slash or capitals', () => {
    expect(choosePage(at('/construtor'))).toBe('builder')
    expect(choosePage(at('/construtor/'))).toBe('builder')
    expect(choosePage(at('/Construtor'))).toBe('builder')
    expect(choosePage(at('/construtores'))).toBe('home')
  })

  it('an old shared link ("/#s=...") opens the builder straight away, on any path', () => {
    expect(choosePage(at('/', '#s=abc'))).toBe('builder')
    expect(choosePage(at('/outra', '#s=abc'))).toBe('builder')
    expect(choosePage(at('/construtor', '#s=abc'))).toBe('builder')
  })

  it('a hash that is not a stadium stays on the home; an empty or broken link goes to the builder (it warns there)', () => {
    expect(choosePage(at('/', '#rodape'))).toBe('home')
    expect(choosePage(at('/', '#s='))).toBe('builder')
  })

  it('the test stadium (?estadio=grande) opens the builder only in development', () => {
    expect(choosePage(at('/', '', '?estadio=grande'), true)).toBe('builder')
    expect(choosePage(at('/', '', '?estadio=grande'), false)).toBe('home')
  })
})

describe('builderAddress', () => {
  it('moves an old link to "/construtor", keeping the query and the hash', () => {
    expect(builderAddress(at('/', '#s=abc', '?x=1'))).toBe(`${BUILDER_PATH}?x=1#s=abc`)
  })

  it('leaves "/construtor" alone', () => {
    expect(builderAddress(at(BUILDER_PATH, '#s=abc'))).toBeNull()
  })
})
