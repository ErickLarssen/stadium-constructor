// How far the change between day and night has gone (0 = day, 1 = night), shared by the parts of
// the scene that follow it frame by frame (lights, lamps). SceneLighting moves it; the others
// only read it inside useFrame. A plain object, not React state: it changes every frame during
// the change and must not re-render anything.

export const nightAmount = { current: 0 }
