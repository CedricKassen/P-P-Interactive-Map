import { useTranslation } from 'react-i18next'
import { deletePlayer } from '../../db/players'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { useDeleteWithUndo } from '../../hooks/useDeleteWithUndo'
import { useMapsByCharacter } from '../../hooks/useMapsByCharacter'
import { AddCharacterForm } from '../AddCharacterForm'
import { CharacterRow } from './CharacterRow'
import { LaneHeader } from './LaneHeader'
import { PlayerFields } from './PlayerFields'

export function PlayersSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const deleteWithUndo = useDeleteWithUndo()
  const players = useLiveRows(
    (db) => db.players.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )
  const mapsByCharacter = useMapsByCharacter(adventureId)

  return (
    <section aria-labelledby="players-heading" className="lane">
      <LaneHeader id="players-heading" title={t('players.heading')} count={players.length} />
      <div className="lane-body">
        {players.length === 0 ? (
          <p className="hint">{t('players.empty')}</p>
        ) : (
          <ul className="rows">
            {players.map((player) => (
              <CharacterRow
                key={player.id}
                adventureId={adventureId}
                character={player}
                maps={mapsByCharacter.get(player.id)}
                onRename={(name) => db.players.update(player.id, { name })}
                onRecolor={(color) => db.players.update(player.id, { color })}
                onDelete={() => deleteWithUndo(player.name, () => deletePlayer(db, player.id))}
              >
                <div className="row-extra">
                  <PlayerFields player={player} />
                </div>
              </CharacterRow>
            ))}
          </ul>
        )}
      </div>
      <div className="lane-footer">
        <AddCharacterForm
          onAdd={(player) =>
            db.players.add({
              id: crypto.randomUUID(),
              adventureId,
              ...player,
              createdAt: new Date().toISOString(),
            })
          }
        />
      </div>
    </section>
  )
}
