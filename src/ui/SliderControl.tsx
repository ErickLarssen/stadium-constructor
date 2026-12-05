// A reusable slider: label on the left, formatted value on the right, slider below.

import { useId } from 'react'
import type { Range } from '../core/tierLimits'

interface SliderControlProps {
  label: string
  value: number
  range: Range
  /** Turns the number into the text shown next to the label, e.g. "8,0 m". */
  format: (value: number) => string
  onChange: (value: number) => void
  /** Short help text shown under the slider. */
  hint?: string
}

export default function SliderControl({ label, value, range, format, onChange, hint }: SliderControlProps) {
  const id = useId()
  return (
    <div className="slider-control">
      <div className="slider-control__header">
        <label htmlFor={id}>{label}</label>
        <output htmlFor={id}>{format(value)}</output>
      </div>
      <input
        id={id}
        type="range"
        min={range.min}
        max={range.max}
        step={range.step}
        value={value}
        onChange={(event) => onChange(Number(event.target.value))}
      />
      {hint && <p className="slider-control__hint">{hint}</p>}
    </div>
  )
}
