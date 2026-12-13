// Everything around the stadium stands on the street (phase 32, step 3): with a sunken stadium the
// street is above the pitch, so the landscape, the surroundings and the lot go up with it.

import type { ReactNode } from 'react'
import { streetLevel } from '../core/siteLimits'
import { useStadiumStore } from '../store/useStadiumStore'

export default function StreetLevel({ children }: { children: ReactNode }) {
  const level = useStadiumStore((state) => streetLevel(state.spec.site))
  return <group position={[0, level, 0]}>{children}</group>
}
