// The reflection picture of photo mode (phase 38, step 2): made by PhotoEnvironment, read by every
// realistic material (SurfaceMaterial). Screen state only, like sunShadowState: not part of the stadium.

import type { Texture } from 'three'
import { create } from 'zustand'

/** The current reflection picture and its strength (null outside photo mode). */
export const usePhotoEnvironment = create<{ map: Texture | null; intensity: number }>()(() => ({ map: null, intensity: 0 }))
