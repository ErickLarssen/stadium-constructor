// The click of "Foto realista no Gemini" (phase 40, step 2a), in the order that works in the browsers.
// Everything must happen inside the click (the browser allows a new tab, a copy and a download only
// while the click lasts), and before the new tab opens: once it opens, the site loses the focus (the
// copy can be refused) and its tab is in the background (no frame is drawn, so the photo is taken now,
// not on the next frame). So: copy, take and save the photo, then open Gemini. The steps are given
// by the caller (the DOM in the app, fakes in the tests).

/** Where the user makes the picture, with their own account (decision of 2026-12-18, ARQUITETURA.md). */
export const GEMINI_URL = 'https://gemini.google.com/app'

export interface GeminiSteps {
  /** Puts the text on the clipboard at once; whether it worked. */
  copy: (text: string) => boolean
  /** Draws the scene and returns the picture (a data URL), or null if there is no scene. */
  capture: () => string | null
  download: (url: string, fileName: string) => void
  open: (url: string) => void
}

export interface GeminiResult {
  copied: boolean
  /** Whether the photo was saved (with this file name). */
  saved: boolean
  fileName: string
  text: string
}

export function runGeminiPhoto(text: string, fileName: string, steps: GeminiSteps): GeminiResult {
  const copied = steps.copy(text)
  const picture = steps.capture()
  if (picture) steps.download(picture, fileName)
  steps.open(GEMINI_URL)
  return { copied, saved: picture !== null, fileName, text }
}
