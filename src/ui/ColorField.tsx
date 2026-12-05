// A color picker with its label. Used for the club colors, the roof and the seats.

import type { ReactNode } from 'react'

interface ColorFieldProps {
  label: string
  value: string
  onChange: (color: string) => void
  /** Optional extra content on the right (e.g. a "usar padrão" button). */
  children?: ReactNode
}

export default function ColorField({ label, value, onChange, children }: ColorFieldProps) {
  return (
    <label className="color-control">
      <span className="color-control__label">{label}</span>
      {children}
      <input type="color" value={value} onChange={(event) => onChange(event.target.value)} />
    </label>
  )
}
