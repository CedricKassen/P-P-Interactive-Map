import { useState } from 'react'

type CommitFieldProps = {
  /** Shown beside the field. */
  label: string
  /** What the field is called for a screen reader, if the label alone does not tell it from its neighbours. */
  fullLabel?: string
  /** What is stored; blank for nothing. */
  value: string
  /** Called with the trimmed text when it differs from what is stored. */
  onCommit: (text: string) => unknown
  type?: 'text' | 'number'
  maxLength?: number
}

/**
 * A small labelled field for a stored value. Typing changes nothing yet: Enter
 * or leaving the field keeps what was typed, Escape what was stored.
 */
export function CommitField({
  label,
  fullLabel,
  value,
  onCommit,
  type = 'text',
  maxLength,
}: CommitFieldProps) {
  const [text, setText] = useState(value)
  // What is stored changed under the field (an undo, another tab): show that.
  const [seen, setSeen] = useState(value)
  if (seen !== value) {
    setSeen(value)
    setText(value)
  }

  const commit = () => {
    const next = text.trim()
    setText(next)
    if (next !== value) void onCommit(next)
  }

  return (
    <label className="commit-field" data-type={type}>
      <span>{label}</span>
      <input
        type={type}
        aria-label={fullLabel}
        value={text}
        maxLength={maxLength}
        onChange={(event) => setText(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            commit()
          } else if (event.key === 'Escape') {
            setText(value)
          }
        }}
      />
    </label>
  )
}

type NumberFieldProps = {
  label: string
  fullLabel?: string
  value: number | undefined
  /** Called with undefined when the field was emptied. */
  onCommit: (value: number | undefined) => unknown
}

/** A `CommitField` for a number that need not be set. */
export function NumberField({ value, onCommit, ...rest }: NumberFieldProps) {
  return (
    <CommitField
      {...rest}
      type="number"
      value={value === undefined ? '' : String(value)}
      onCommit={(text) => {
        const next = text === '' ? undefined : Number(text)
        if (next === undefined || Number.isFinite(next)) return onCommit(next)
      }}
    />
  )
}
