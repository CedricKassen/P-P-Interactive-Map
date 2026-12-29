import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import type { MangoQuery } from 'rxdb'
import { useLiveRxQuery, useRxDatabase } from 'rxdb/plugins/react'
import type { AppCollections } from '../../db/database'
import type { PlayerDocType } from '../../db/schemas/player'
import { AddCharacterForm } from '../AddCharacterForm'
import { ColorSwatch } from '../ColorSwatch'

export function PlayersSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useRxDatabase<AppCollections>()
  const playersQuery = useMemo<MangoQuery<PlayerDocType>>(
    () => ({ selector: { adventureId }, sort: [{ name: 'asc' }] }),
    [adventureId],
  )
  const { results: players } = useLiveRxQuery<PlayerDocType>({
    collection: 'players',
    query: playersQuery,
  })

  return (
    <section aria-labelledby="players-heading">
      <h3 id="players-heading">{t('players.heading')}</h3>
      <AddCharacterForm
        label={t('players.new')}
        submitLabel={t('players.add')}
        defaultColor="#3b82f6"
        onAdd={({ name, color }) =>
          db.players.insert({
            id: crypto.randomUUID(),
            adventureId,
            name,
            color,
            createdAt: new Date().toISOString(),
          })
        }
      />

      {players.length === 0 ? (
        <p>{t('players.empty')}</p>
      ) : (
        <ul>
          {players.map((player) => (
            <li key={player.id}>
              <ColorSwatch color={player.color} />
              <span>{player.name}</span>
              <button
                type="button"
                aria-label={t('common.delete', { name: player.name })}
                onClick={() => void player.remove()}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
