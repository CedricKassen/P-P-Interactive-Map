import { useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'

type AddCharacterFormProps = {
  onAdd: (character: {
    name: string
    playerName?: string
    hp?: number
    color: string
  }) => Promise<unknown>
}

/**
 * A new player character: its name, and if wanted who plays it, its life
 * points and its colour. Ignores a blank character name.
 */
export function AddCharacterForm({ onAdd }: AddCharacterFormProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const [playerName, setPlayerName] = useState('')
  const [hp, setHp] = useState('')
  const [color, setColor] = useState('#3b82f6')
  const nameField = useRef<HTMLInputElement>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) {
      nameField.current?.focus()
      return
    }
    await onAdd({
      name: trimmed,
      // Left out rather than stored blank.
      ...(playerName.trim() && { playerName: playerName.trim() }),
      ...(hp.trim() && Number.isFinite(Number(hp)) && { hp: Number(hp) }),
      color,
    })
    setName('')
    setPlayerName('')
    setHp('')
  }

  return (
    <form onSubmit={handleSubmit} className="add-character">
      <label>
        {t('players.new')}{' '}
        <input ref={nameField} value={name} onChange={(event) => setName(event.target.value)} />
      </label>
      <label>
        {t('players.playerName')}{' '}
        <input
          value={playerName}
          maxLength={80}
          onChange={(event) => setPlayerName(event.target.value)}
        />
      </label>
      <label className="narrow">
        {t('players.hp')}{' '}
        <input type="number" value={hp} onChange={(event) => setHp(event.target.value)} />
      </label>
      <input
        type="color"
        aria-label={t('common.color')}
        value={color}
        onChange={(event) => setColor(event.target.value)}
      />
      <button type="submit">{t('players.add')}</button>
    </form>
  )
}
