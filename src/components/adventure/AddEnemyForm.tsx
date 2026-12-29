import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '../../paths'

type AddEnemyFormProps = {
  /** The enemy types of the catalogue to choose from. */
  types: { id: string; name: string }[]
  onAdd: (enemy: { name: string; color: string; typeId: string }) => Promise<unknown>
}

/** Name, colour and type of a new enemy. Without any enemy type it points to the catalogue. */
export function AddEnemyForm({ types, onAdd }: AddEnemyFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [color, setColor] = useState('#ef4444')
  const [chosenTypeId, setChosenTypeId] = useState('')
  // Falls back to the first type, also when the chosen one has been deleted meanwhile.
  const typeId = types.some((type) => type.id === chosenTypeId) ? chosenTypeId : types[0]?.id

  if (!typeId) {
    return (
      <p>
        {t('enemies.noTypes')} <Link to={paths.catalogue()}>{t('enemies.openCatalogue')}</Link>
      </p>
    )
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed || !typeId) return
    await onAdd({ name: trimmed, color, typeId })
    setName('')
  }

  return (
    <form onSubmit={handleSubmit}>
      <label>
        {t('enemies.new')} <input value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        {t('enemies.type')}{' '}
        <select value={typeId} onChange={(event) => setChosenTypeId(event.target.value)}>
          {types.map((type) => (
            <option key={type.id} value={type.id}>
              {type.name}
            </option>
          ))}
        </select>
      </label>
      <input
        type="color"
        aria-label={t('common.color')}
        value={color}
        onChange={(event) => setColor(event.target.value)}
      />
      <button type="submit">{t('enemies.add')}</button>
    </form>
  )
}
