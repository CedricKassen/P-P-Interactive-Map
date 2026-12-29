import { useTranslation } from 'react-i18next'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { deletePlayer } from '../../db/players'
import { AddCharacterForm } from '../AddCharacterForm'
import { useMapsByCharacter } from '../../hooks/useMapsByCharacter'
import { ColorSwatch } from '../ColorSwatch'
import { PlacedOnMaps } from './PlacedOnMaps'

export function PlayersSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const players = useLiveRows(
    (db) => db.players.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )
  const mapsByCharacter = useMapsByCharacter(adventureId)

  return (
    <section aria-labelledby="players-heading">
      <h3 id="players-heading">{t('players.heading')}</h3>
      <AddCharacterForm
        label={t('players.new')}
        submitLabel={t('players.add')}
        defaultColor="#3b82f6"
        onAdd={({ name, color }) =>
          db.players.add({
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
              <PlacedOnMaps adventureId={adventureId} maps={mapsByCharacter.get(player.id)} />
              <button
                type="button"
                aria-label={t('common.delete', { name: player.name })}
                onClick={() => void deletePlayer(db, player.id)}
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
