// A text box for a name. The name is saved when you leave the box or press Enter,
// so typing a whole name counts as ONE undo step (not one step per letter).
// Esc gives up the change.
//
// Tip for whoever uses it: give it key={value}, so the box starts over
// when the saved name changes from outside (e.g. Desfazer).

import { useState } from 'react'

interface NameFieldProps {
  label: string
  value: string
  maxLength: number
  onCommit: (value: string) => void
  /** Optional: cleans what is typed, as it is typed (e.g. capitals only, for the crest initials). */
  clean?: (value: string) => string
}

export default function NameField({ label, value, maxLength, onCommit, clean }: NameFieldProps) {
  const [draft, setDraft] = useState(value)

  return (
    <label className="name-field">
      <span className="name-field__label">{label}</span>
      <input
        type="text"
        className="name-field__input"
        value={draft}
        maxLength={maxLength}
        onChange={(event) => setDraft(clean ? clean(event.target.value) : event.target.value)}
        onBlur={() => onCommit(draft.trim())}
        onKeyDown={(event) => {
          if (event.key === 'Enter') event.currentTarget.blur()
          if (event.key === 'Escape') {
            setDraft(value)
            // Wait for the reset to show before leaving the box (blur saves the draft).
            const input = event.currentTarget
            requestAnimationFrame(() => input.blur())
          }
        }}
      />
    </label>
  )
}
