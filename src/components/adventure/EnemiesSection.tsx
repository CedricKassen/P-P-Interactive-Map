import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import {
  addEnemy,
  addEnemyToGroup,
  addEnemyToNewGroup,
  deleteEnemy,
  removeEnemyFromGroup,
  renameEnemyGroup,
} from '../../db/enemies'
import type { EnemyDocType } from '../../db/schemas/enemy'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { useDeleteWithUndo } from '../../hooks/useDeleteWithUndo'
import { useMapsByCharacter } from '../../hooks/useMapsByCharacter'
import { usePointerDrag } from '../../hooks/usePointerDrag'
import { useToast } from '../../state/toasts'
import { EditableName } from '../ui/EditableName'
import { Icon } from '../ui/Icon'
import { Menu } from '../ui/Menu'
import { AddEnemyForm } from './AddEnemyForm'
import { CharacterRow } from './CharacterRow'
import { DoneToggle } from './DoneToggle'
import { EnemyDetails } from './EnemyDetails'
import { LaneHeader } from './LaneHeader'

/** Where an enemy can be moved: a group by its id, a group yet to be made, or out of all groups. */
const NEW_GROUP = 'new'
const NO_GROUP = 'none'

/** The place an enemy would be dropped at a window position, as marked with `data-drop`. */
function dropTargetAt(at: { x: number; y: number }): string | null {
  // Not there under jsdom, which has no layout.
  const element = document.elementFromPoint?.(at.x, at.y)
  return element?.closest<HTMLElement>('[data-drop]')?.dataset.drop ?? null
}

/**
 * Enemies of an adventure, arranged by group. A group exists as long as it has
 * enemies: one is started by moving an enemy to "New group", and is gone when
 * the last one leaves. An enemy is moved through its menu, or by dragging it
 * by its handle onto a group.
 */
export function EnemiesSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const toast = useToast()
  const deleteWithUndo = useDeleteWithUndo()
  const enemies = useLiveRows(
    (db) => db.enemies.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )
  const groups = useLiveRows(
    (db) => db.enemyGroups.where('adventureId').equals(adventureId).sortBy('createdAt'),
    [adventureId],
  )
  const types = useLiveRows((db) => db.catalogue.where('kind').equals('enemy').sortBy('name'), [])
  const catalogueItems = useLiveRows(
    (db) => db.catalogue.where('kind').equals('item').sortBy('name'),
    [],
  )
  const typeNames = new Map(types.map((type) => [type.id, type.name]))
  const mapsByCharacter = useMapsByCharacter(adventureId)

  const named = groups.map((group, index) => ({
    ...group,
    label: group.name ?? t('enemies.group', { number: index + 1 }),
  }))
  const groupIds = new Set(groups.map((group) => group.id))
  // An enemy whose group is not known (yet) is shown as ungrouped rather than hidden.
  const groupOf = (enemy: EnemyDocType) =>
    enemy.groupId && groupIds.has(enemy.groupId) ? enemy.groupId : NO_GROUP
  const ungrouped = enemies.filter((enemy) => groupOf(enemy) === NO_GROUP)

  async function move(enemy: EnemyDocType, target: string | null) {
    if (!target || target === groupOf(enemy)) return
    const { name } = enemy
    try {
      if (target === NO_GROUP) {
        await removeEnemyFromGroup(db, enemy.id)
        toast({ message: t('enemies.ungroupedNow', { name }), key: 'enemy-moved' })
        return
      }
      if (target === NEW_GROUP) await addEnemyToNewGroup(db, enemy.id)
      else await addEnemyToGroup(db, enemy.id, target)
      // A new group has no name yet: it goes by the number after the last.
      const group =
        named.find((group) => group.id === target)?.label ??
        t('enemies.group', { number: groups.length + 1 })
      toast({ message: t('enemies.moved', { name, group }), key: 'enemy-moved' })
    } catch {
      toast({ message: t('common.failed') })
    }
  }

  const { drag, handlers } = usePointerDrag<EnemyDocType>(
    (enemy, at) => void move(enemy, dropTargetAt(at)),
  )
  const over = drag ? dropTargetAt(drag.at) : null

  const renderEnemies = (list: EnemyDocType[]) => (
    <ul className="rows">
      {list.map((enemy) => (
        <CharacterRow
          key={enemy.id}
          adventureId={adventureId}
          character={enemy}
          done={enemy.slain}
          maps={mapsByCharacter.get(enemy.id)}
          onRename={(name) => db.enemies.update(enemy.id, { name })}
          onRecolor={(color) => db.enemies.update(enemy.id, { color })}
          onDelete={() => deleteWithUndo(enemy.name, () => deleteEnemy(db, enemy.id))}
          before={
            // For pointers only: the menu does the same for keyboards and screen readers.
            <span
              className="drag-handle"
              title={t('enemies.dragLabel', { name: enemy.name })}
              aria-hidden="true"
              {...handlers(enemy)}
            >
              <Icon name="grip" />
            </span>
          }
          detail={<span className="enemy-type">{typeNames.get(enemy.typeId)}</span>}
          actions={
            <>
              <DoneToggle
                label={t('enemies.slain')}
                fullLabel={t('enemies.slainNamed', { name: enemy.name })}
                checked={!!enemy.slain}
                onChange={(slain) => db.enemies.update(enemy.id, { slain })}
              />
              <Menu
                label={t('enemies.moveLabel', { name: enemy.name })}
                button={<Icon name="group" />}
              >
                {named.map((group) => (
                  <button
                    key={group.id}
                    type="button"
                    role="menuitemradio"
                    aria-checked={groupOf(enemy) === group.id}
                    onClick={() => void move(enemy, group.id)}
                  >
                    {group.label}
                  </button>
                ))}
                <button type="button" role="menuitem" onClick={() => void move(enemy, NEW_GROUP)}>
                  {t('enemies.newGroup')}
                </button>
                <button
                  type="button"
                  role="menuitemradio"
                  aria-checked={groupOf(enemy) === NO_GROUP}
                  onClick={() => void move(enemy, NO_GROUP)}
                >
                  {t('enemies.noGroup')}
                </button>
              </Menu>
            </>
          }
        >
          <EnemyDetails enemy={enemy} catalogueItems={catalogueItems} />
        </CharacterRow>
      ))}
    </ul>
  )

  return (
    <section aria-labelledby="enemies-heading" className="lane">
      <LaneHeader id="enemies-heading" title={t('enemies.heading')} count={enemies.length} />
      <div className="lane-body">
        {enemies.length === 0 ? (
          <p className="hint">{t('enemies.empty')}</p>
        ) : (
          <div className="enemy-groups">
            {named.map((group) => (
              <DropZone
                key={group.id}
                target={group.id}
                label={group.label}
                over={over}
                heading={
                  <EditableName
                    name={group.label}
                    initial={group.name ?? ''}
                    allowBlank
                    onRename={(name) => renameEnemyGroup(db, group.id, name)}
                  >
                    <h4>{group.label}</h4>
                  </EditableName>
                }
              >
                {renderEnemies(enemies.filter((enemy) => enemy.groupId === group.id))}
              </DropZone>
            ))}

            {(ungrouped.length > 0 || drag) && (
              <DropZone
                target={NO_GROUP}
                label={t('enemies.ungrouped')}
                over={over}
                heading={groups.length > 0 && <h4>{t('enemies.noGroup')}</h4>}
                unboxed={groups.length === 0}
              >
                {renderEnemies(ungrouped)}
              </DropZone>
            )}

            {drag && (
              <DropZone target={NEW_GROUP} label={t('enemies.newGroup')} over={over}>
                <p>{t('enemies.newGroupHint')}</p>
              </DropZone>
            )}
          </div>
        )}
      </div>
      <div className="lane-footer">
        <AddEnemyForm types={types} onAdd={(enemy) => addEnemy(db, { adventureId, ...enemy })} />
      </div>

      {drag && (
        <div className="map-drag-ghost" style={{ left: drag.at.x, top: drag.at.y }}>
          <span className="swatch" data-kind="enemy" style={{ backgroundColor: drag.item.color }} />
          <span>{drag.item.name}</span>
        </div>
      )}
    </section>
  )
}

type DropZoneProps = {
  /** What `data-drop` says: where an enemy let go here is moved to. */
  target: string
  label: string
  /** The target the dragged enemy is over, if any. */
  over: string | null
  heading?: ReactNode
  /** Draws no box around the zone unless an enemy is dragged over it. */
  unboxed?: boolean
  children: ReactNode
}

function DropZone({ target, label, over, heading, unboxed, children }: DropZoneProps) {
  return (
    <div
      role="group"
      aria-label={label}
      className={unboxed ? 'drop-zone drop-zone-unboxed' : 'drop-zone'}
      data-drop={target}
      data-over={over === target ? '' : undefined}
    >
      {heading && <div className="drop-zone-heading">{heading}</div>}
      {children}
    </div>
  )
}
