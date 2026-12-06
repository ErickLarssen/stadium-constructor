// The user's own crest image (phase 19, step 6), kept apart from the stadium (persistence/crestImage.ts):
// it is NOT part of the StadiumSpec, so it is not in the undo history nor in the share link.
// `image` is ready to draw (a canvas); every place that draws the crest uses it instead of the
// drawn crest when there is one.

import { create } from 'zustand'
import { CREST_IMAGE_MAX_FILE, fitInside, readCrestImage, removeCrestImage, writeCrestImage } from '../persistence/crestImage'
import { getBrowserStorage } from '../persistence/localSave'

interface CrestImageState {
  /** The picture, ready to draw; null = use the drawn crest. */
  image: HTMLCanvasElement | null
  /** The saved picture (PNG data URL), for the panel preview. */
  data: string | null
  /** Grows every time the image changes (cheap to compare, e.g. to know when to redraw the screens). */
  version: number
  /** Reads a file chosen by the user. Returns a message in Portuguese if it did not work (null = fine). */
  chooseFile: (file: File) => Promise<string | null>
  remove: () => void
}

/** Draws a loaded picture on a new canvas, shrunk to fit CREST_IMAGE_MAX. */
function toCanvas(source: CanvasImageSource & { width: number; height: number }): HTMLCanvasElement {
  const { width, height } = fitInside(source.width, source.height)
  const canvas = document.createElement('canvas')
  canvas.width = width
  canvas.height = height
  canvas.getContext('2d')!.drawImage(source, 0, 0, width, height)
  return canvas
}

function loadImage(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const image = new Image()
    image.onload = () => resolve(image)
    image.onerror = () => reject(new Error('image'))
    image.src = src
  })
}

export const useCrestImageStore = create<CrestImageState>((set) => ({
  image: null,
  data: null,
  version: 0,

  chooseFile: async (file) => {
    if (!file.type.startsWith('image/')) return 'Escolha um arquivo de imagem (PNG, JPG, WebP...).'
    if (file.size > CREST_IMAGE_MAX_FILE) return 'A imagem é grande demais (máximo 10 MB).'
    const url = URL.createObjectURL(file)
    try {
      const canvas = toCanvas(await loadImage(url))
      const data = canvas.toDataURL('image/png')
      const saved = writeCrestImage(getBrowserStorage(), data)
      set((state) => ({ image: canvas, data, version: state.version + 1 }))
      return saved ? null : 'O navegador não deixou guardar a imagem: ela some ao recarregar a página.'
    } catch {
      return 'Não foi possível abrir essa imagem.'
    } finally {
      URL.revokeObjectURL(url)
    }
  },

  remove: () => {
    removeCrestImage(getBrowserStorage())
    set((state) => ({ image: null, data: null, version: state.version + 1 }))
  },
}))

// At startup: the image saved in this browser, if any.
const saved = readCrestImage(getBrowserStorage())
if (saved) {
  loadImage(saved)
    .then((image) => useCrestImageStore.setState((state) => ({ image: toCanvas(image), data: saved, version: state.version + 1 })))
    .catch(() => undefined)
}
