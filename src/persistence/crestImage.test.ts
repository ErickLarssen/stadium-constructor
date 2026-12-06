import { describe, expect, it } from 'vitest'
import { CREST_IMAGE_KEY, fitInside, isCrestImageData, readCrestImage, removeCrestImage, writeCrestImage } from './crestImage'
import type { StorageLike } from './localSave'

function fakeStorage(full = false): StorageLike & { data: Map<string, string> } {
  const data = new Map<string, string>()
  return {
    data,
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      if (full) throw new Error('QuotaExceededError')
      data.set(key, value)
    },
    removeItem: (key) => void data.delete(key),
  }
}

const PNG = 'data:image/png;base64,iVBORw0KGgo='

describe('own crest image', () => {
  it('shrinks to fit 512 px on its longest side, keeps the shape, never enlarges', () => {
    expect(fitInside(2048, 1024)).toEqual({ width: 512, height: 256 })
    expect(fitInside(300, 900)).toEqual({ width: 171, height: 512 })
    expect(fitInside(100, 80)).toEqual({ width: 100, height: 80 })
    expect(fitInside(5000, 1)).toEqual({ width: 512, height: 1 })
  })

  it('only PNG data URLs', () => {
    expect(isCrestImageData(PNG)).toBe(true)
    expect(isCrestImageData('data:image/svg+xml;base64,PHN2Zz4=')).toBe(false)
    expect(isCrestImageData('https://example.com/a.png')).toBe(false)
  })

  it('saved apart from the stadium; read back; removed; anything else ignored', () => {
    const storage = fakeStorage()
    expect(readCrestImage(storage)).toBeNull()
    expect(writeCrestImage(storage, PNG)).toBe(true)
    expect(storage.data.get(CREST_IMAGE_KEY)).toBe(PNG)
    expect(readCrestImage(storage)).toBe(PNG)
    removeCrestImage(storage)
    expect(readCrestImage(storage)).toBeNull()
    storage.data.set(CREST_IMAGE_KEY, 'javascript:alert(1)')
    expect(readCrestImage(storage)).toBeNull()
  })

  it('full or blocked storage: false, nothing breaks', () => {
    expect(writeCrestImage(fakeStorage(true), PNG)).toBe(false)
    expect(writeCrestImage(null, PNG)).toBe(false)
    expect(readCrestImage(null)).toBeNull()
  })
})
