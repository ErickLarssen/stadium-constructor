import { describe, expect, it } from 'vitest'
import { GEMINI_URL, runGeminiPhoto, type GeminiSteps } from './geminiPhoto'

function fakeSteps(options: { copy?: boolean; picture?: string | null } = {}) {
  const calls: string[] = []
  const steps: GeminiSteps = {
    copy: (text) => (calls.push(`copy:${text}`), options.copy ?? true),
    capture: () => (calls.push('capture'), options.picture === undefined ? 'data:image/png;base64,AAA' : options.picture),
    download: (url, name) => calls.push(`download:${url}:${name}`),
    open: (url) => calls.push(`open:${url}`),
  }
  return { steps, calls }
}

describe('the Gemini click (phase 40, step 2a)', () => {
  it('copies, takes and saves the photo, and only then opens Gemini', () => {
    const { steps, calls } = fakeSteps()
    const result = runGeminiPhoto('texto', 'arena-2026-12-18.png', steps)
    expect(calls).toEqual(['copy:texto', 'capture', 'download:data:image/png;base64,AAA:arena-2026-12-18.png', `open:${GEMINI_URL}`])
    expect(result).toEqual({ copied: true, saved: true, fileName: 'arena-2026-12-18.png', text: 'texto' })
  })

  it('a refused copy or a missing scene still opens Gemini, and says what failed', () => {
    const { steps, calls } = fakeSteps({ copy: false, picture: null })
    const result = runGeminiPhoto('texto', 'a.png', steps)
    expect(calls).toEqual(['copy:texto', 'capture', `open:${GEMINI_URL}`])
    expect(result.copied).toBe(false)
    expect(result.saved).toBe(false)
  })

  it('opens the Gemini app page', () => {
    expect(GEMINI_URL).toBe('https://gemini.google.com/app')
  })
})
