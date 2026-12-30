import { useState, type FormEvent } from 'react'

type AddByNameFormProps = {
  label: string
  submitLabel: string
  onAdd: (name: string) => Promise<unknown>
}

/** A single name field with a submit button; ignores blank names. */
export function AddByNameForm({ label, submitLabel, onAdd }: AddByNameFormProps) {
  const [name, setName] = useState('')

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    await onAdd(trimmed)
    setName('')
  }

  return (
    <form onSubmit={handleSubmit} className="add-form">
      <label>
        {label} <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <button type="submit">{submitLabel}</button>
    </form>
  )
}
