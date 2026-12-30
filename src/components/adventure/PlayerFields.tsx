import { useTranslation } from 'react-i18next'
import type { PlayerDocType } from '../../db/schemas/player'
import { useDatabase } from '../../hooks/useDatabase'
import { CommitField, NumberField } from '../ui/CommitField'

/** Who plays a character and its life points: in its row on the adventure page, and beside a map. */
export function PlayerFields({ player }: { player: PlayerDocType }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const { name } = player

  return (
    <div className="fields">
      <CommitField
        label={t('players.playerName')}
        fullLabel={t('players.playerNameOf', { name })}
        value={player.playerName ?? ''}
        maxLength={80}
        // Setting a property to undefined deletes it.
        onCommit={(text) => db.players.update(player.id, { playerName: text || undefined })}
      />
      <NumberField
        label={t('players.hp')}
        fullLabel={t('common.fieldOf', { field: t('players.hp'), name })}
        value={player.hp}
        onCommit={(hp) => db.players.update(player.id, { hp })}
      />
    </div>
  )
}
