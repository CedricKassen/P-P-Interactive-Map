import { useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

type AddEnemyFormProps = {
  /** The enemy types of the catalogue, offered while typing. */
  types: { id: string; name: string }[]
  onAdd: (enemy: { name: string; color: string; typeName: string }) => Promise<unknown>
}

/**
 * Name, type and colour of a new enemy. The type is typed, not chosen: the
 * ones there are get suggested, and a new one is simply added to the
 * catalogue. Nothing is filled in for it, so no enemy gets a type by accident.
 */
export function AddEnemyForm({ types, onAdd }: AddEnemyFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [typeName, setTypeName] = useState('')
  const [color, setColor] = useState('#ef4444')
  const [typeMissing, setTypeMissing] = useState(false)
  const typeField = useRef<HTMLInputElement>(null)
  const nameField = useRef<HTMLInputElement>(null)
  const listId = useId()
  const hintId = useId()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      nameField.current?.focus()
      return
    }
    if (!typeName.trim()) {
      setTypeMissing(true)
      typeField.current?.focus()
      return
    }
    await onAdd({ name: trimmed, color, typeName: typeName.trim() })
    setName('')
    setTypeName('')
    // Ready for the next one.
    nameField.current?.focus()
  }

  return (
    <form onSubmit={handleSubmit} className="add-enemy">
      <label>
        {t('enemies.new')}{' '}
        <input ref={nameField} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        {t('enemies.type')}{' '}
        <input
          ref={typeField}
          value={typeName}
          list={listId}
          placeholder={t('enemies.typePlaceholder')}
          aria-describedby={hintId}
          aria-invalid={typeMissing || undefined}
          onChange={(event) => {
            setTypeName(event.target.value)
            setTypeMissing(false)
          }}
        />
      </label>
      <datalist id={listId}>
        {types.map((type) => (
          <option key={type.id} value={type.name} />
        ))}
      </datalist>
      <input
        type="color"
        aria-label={t('common.color')}
        value={color}
        onChange={(event) => setColor(event.target.value)}
      />
      <button type="submit">{t('enemies.add')}</button>
      <p id={hintId} className="form-hint" role={typeMissing ? 'alert' : undefined}>
        {typeMissing ? t('enemies.typeMissing') : t('enemies.typeHint')}
      </p>
    </form>
  )
}
