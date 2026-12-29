import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

type AddCharacterFormProps = {
  label: string
  submitLabel: string
  defaultColor: string
  onAdd: (character: { name: string; color: string }) => Promise<unknown>
}

/** A name field plus a colour picker; ignores blank names. */
export function AddCharacterForm({
  label,
  submitLabel,
  defaultColor,
  onAdd,
}: AddCharacterFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [color, setColor] = useState(defaultColor)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    await onAdd({ name: trimmed, color })
    setName('')
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>
        {label} <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <input
        type="color"
        aria-label={t('common.color')}
        value={color}
        onChange={(event) => setColor(event.target.value)}
      />
      <button type="submit">{submitLabel}</button>
    </form>
  )
}
