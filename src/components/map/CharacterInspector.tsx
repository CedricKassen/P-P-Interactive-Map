import { useTranslation } from 'react-i18next'
import type { EnemyDocType } from '../../db/schemas/enemy'
import type { PlayerDocType } from '../../db/schemas/player'
import { useDatabase } from '../../hooks/useDatabase'
import { DoneToggle } from '../adventure/DoneToggle'
import { EnemyFields, type DropsMode } from '../adventure/EnemyDetails'
import { PlayerFields } from '../adventure/PlayerFields'
import { CommitField } from '../ui/CommitField'

type CharacterInspectorProps =
  | { kind: 'player'; character: PlayerDocType }
  | {
      kind: 'enemy'
      character: EnemyDocType
      /** The items of the catalogue, offered while typing what the enemy drops. */
      catalogueItems: { id: string; name: string }[]
      /** What it drops is changed in the editor, read while running a session, and kept from the players until it is slain. */
      drops: DropsMode
    }

/**
 * The selected player or enemy, beside the map, under a heading of the panel that folds it away: everything about it that can
 * also be changed on the adventure page. A character belongs to the adventure,
 * not to this map, so these changes are not part of the map's undo.
 */
export function CharacterInspector(props: CharacterInspectorProps) {
  const { t } = useTranslation()
  const db = useDatabase()
  const { kind, character } = props
  const { id, name } = character
  const table = kind === 'player' ? db.players : db.enemies

  return (
    <div className="inspector">
      <div className="fields">
        <CommitField
          label={t('map.item.name')}
          value={name}
          maxLength={80}
          // A blank name is not a name: it keeps the one it has.
          onCommit={(text) => text && table.update(id, { name: text })}
        />
      </div>
      <label className="field">
        {t('common.color')}
        <input
          type="color"
          value={character.color}
          onChange={(event) => void table.update(id, { color: event.target.value })}
        />
      </label>
      {props.kind === 'player' ? (
        <PlayerFields player={props.character} />
      ) : (
        <>
          <DoneToggle
            label={t('enemies.slain')}
            fullLabel={t('enemies.slainNamed', { name })}
            checked={!!props.character.slain}
            onChange={(slain) => db.enemies.update(id, { slain })}
          />
          <EnemyFields
            enemy={props.character}
            catalogueItems={props.catalogueItems}
            drops={props.drops}
          />
        </>
      )}
    </div>
  )
}
