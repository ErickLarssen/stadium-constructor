// The browser side of "Foto realista no Gemini" (phase 40, step 2a): the real copy, photo, download and
// new tab given to runGeminiPhoto (core/geminiPhoto.ts), which keeps them in the order that works.

import { geminiPrompt } from '../core/geminiPrompt'
import { type GeminiResult, runGeminiPhoto } from '../core/geminiPhoto'
import { photoFileName } from '../core/photoFile'
import { photoCaptureState } from '../scene/photoCaptureState'
import { usePhotoStore } from '../store/usePhotoStore'
import { useStadiumStore } from '../store/useStadiumStore'
import { useViewStore } from '../store/useViewStore'

/**
 * Copies at once (the old way, through a hidden text box: it answers right away, while the page still
 * has the focus). If the browser refuses it, the newer clipboard is tried too, but its answer comes
 * late, so the copy counts as failed and the window (step 2b) asks to copy from its box.
 */
export function copyNow(text: string): boolean {
  const box = document.createElement('textarea')
  box.value = text
  box.setAttribute('readonly', '')
  box.style.position = 'fixed'
  box.style.opacity = '0'
  document.body.appendChild(box)
  box.select()
  let copied = false
  try {
    copied = document.execCommand('copy')
  } catch {
    copied = false
  }
  box.remove()
  if (!copied) navigator.clipboard?.writeText(text).catch(() => undefined)
  return copied
}

function download(url: string, fileName: string) {
  const link = document.createElement('a')
  link.href = url
  link.download = fileName
  link.click()
}

/** Runs inside the click of the button. */
export function startGeminiPhoto(): GeminiResult {
  const spec = useStadiumStore.getState().spec
  const photo = usePhotoStore.getState()
  const time = photo.sunset ? 'sunset' : useViewStore.getState().night ? 'night' : 'day'
  const text = geminiPrompt(spec, { time, crowd: photo.crowd })
  const result = runGeminiPhoto(text, photoFileName(spec.meta.stadiumName, new Date()), {
    copy: copyNow,
    capture: () => photoCaptureState.capture?.() ?? null,
    download,
    open: (url) => window.open(url, '_blank', 'noopener'),
  })
  photo.setGemini(result)
  return result
}
