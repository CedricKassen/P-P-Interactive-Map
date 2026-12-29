import { useMemo, useState, type DragEvent, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { MangoQuery, RxDocument } from 'rxdb'
import { useLiveRxQuery, useRxDatabase } from 'rxdb/plugins/react'
import type { AppCollections } from '../../db/database'
import {
  addEnemyToGroup,
  addEnemyToNewGroup,
  deleteEnemy,
  removeEnemyFromGroup,
} from '../../db/enemies'
import type { CatalogueEntryDocType } from '../../db/schemas/catalogueEntry'
import type { EnemyDocType } from '../../db/schemas/enemy'
import type { EnemyGroupDocType } from '../../db/schemas/enemyGroup'
import { ColorSwatch } from '../ColorSwatch'
import { AddEnemyForm } from './AddEnemyForm'

type Enemy = RxDocument<EnemyDocType>

const enemyTypesQuery: MangoQuery<CatalogueEntryDocType> = {
  selector: { kind: 'enemy' },
  sort: [{ name: 'asc' }],
}

/**
 * Enemies of an adventure, arranged by group. Groups have no name or controls
 * of their own: an enemy joins one by being dragged onto it (or onto the
 * "new group" area) and leaves by being dragged back to the ungrouped list.
 */
export function EnemiesSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useRxDatabase<AppCollections>()
  const enemiesQuery = useMemo<MangoQuery<EnemyDocType>>(
    () => ({ selector: { adventureId }, sort: [{ name: 'asc' }] }),
    [adventureId],
  )
  const { results: enemies } = useLiveRxQuery<EnemyDocType>({
    collection: 'enemies',
    query: enemiesQuery,
  })
  const groupsQuery = useMemo<MangoQuery<EnemyGroupDocType>>(
    () => ({ selector: { adventureId }, sort: [{ createdAt: 'asc' }] }),
    [adventureId],
  )
  const { results: groups } = useLiveRxQuery<EnemyGroupDocType>({
    collection: 'enemyGroups',
    query: groupsQuery,
  })
  const { results: types } = useLiveRxQuery<CatalogueEntryDocType>({
    collection: 'catalogue',
    query: enemyTypesQuery,
  })
  const typeNames = new Map(types.map((type) => [type.id, type.name]))
  const [draggedId, setDraggedId] = useState<string | null>(null)

  const groupIds = new Set(groups.map((group) => group.id))
  // An enemy whose group is not known (yet) is shown as ungrouped rather than hidden.
  const ungrouped = enemies.filter((enemy) => !enemy.groupId || !groupIds.has(enemy.groupId))

  /** Runs `move` with the enemy currently being dragged. */
  const onDrop = (move: (enemyId: string) => Promise<void>) => () => {
    if (draggedId) void move(draggedId)
    setDraggedId(null)
  }

  const renderEnemies = (list: Enemy[]) => (
    <ul>
      {list.map((enemy) => (
        <li
          key={enemy.id}
          className="enemy"
          draggable
          onDragStart={(event) => {
            // Firefox only starts a drag once data has been set.
            event.dataTransfer.setData('text/plain', enemy.name)
            event.dataTransfer.effectAllowed = 'move'
            setDraggedId(enemy.id)
          }}
          onDragEnd={() => setDraggedId(null)}
        >
          <ColorSwatch color={enemy.color} />
          <span>{enemy.name}</span>
          <span className="enemy-type">{typeNames.get(enemy.typeId)}</span>
          <button
            type="button"
            aria-label={t('common.delete', { name: enemy.name })}
            onClick={() => void deleteEnemy(db, enemy.id)}
          >
            ×
          </button>
        </li>
      ))}
    </ul>
  )

  return (
    <section aria-labelledby="enemies-heading">
      <h3 id="enemies-heading">{t('enemies.heading')}</h3>
      <AddEnemyForm
        types={types}
        onAdd={(enemy) =>
          db.enemies.insert({
            id: crypto.randomUUID(),
            adventureId,
            ...enemy,
            createdAt: new Date().toISOString(),
          })
        }
      />

      {enemies.length === 0 ? (
        <p>{t('enemies.empty')}</p>
      ) : (
        <div className="enemy-groups">
          <DropZone
            label={t('enemies.ungrouped')}
            unboxed
            active={draggedId !== null}
            onDrop={onDrop((enemyId) => removeEnemyFromGroup(db, enemyId))}
          >
            {renderEnemies(ungrouped)}
          </DropZone>

          {groups.map((group, index) => (
            <DropZone
              key={group.id}
              label={t('enemies.group', { number: index + 1 })}
              active={draggedId !== null}
              onDrop={onDrop((enemyId) => addEnemyToGroup(db, enemyId, group.id))}
            >
              {renderEnemies(enemies.filter((enemy) => enemy.groupId === group.id))}
            </DropZone>
          ))}

          <DropZone
            label={t('enemies.newGroup')}
            onlyWhileDragging
            active={draggedId !== null}
            onDrop={onDrop((enemyId) => addEnemyToNewGroup(db, enemyId))}
          >
            <p>{t('enemies.newGroupHint')}</p>
          </DropZone>
        </div>
      )}
    </section>
  )
}

type DropZoneProps = {
  label: string
  /** Whether an enemy is being dragged, i.e. whether a drop is possible. */
  active: boolean
  /**
   * Hides the zone until an enemy is dragged. It keeps its space while hidden,
   * so the list does not jump under the pointer when a drag starts.
   */
  onlyWhileDragging?: boolean
  /** Draws no box around the zone; it only lights up while an enemy is dragged over it. */
  unboxed?: boolean
  onDrop: () => void
  children: ReactNode
}

function DropZone({ label, active, onlyWhileDragging, unboxed, onDrop, children }: DropZoneProps) {
  const [over, setOver] = useState(false)

  // Without preventDefault on dragover the browser refuses the drop.
  const allowDrop = (event: DragEvent) => {
    if (!active) return
    event.preventDefault()
    event.dataTransfer.dropEffect = 'move'
    setOver(true)
  }

  return (
    <div
      role="group"
      aria-label={label}
      className={unboxed ? 'drop-zone drop-zone-unboxed' : 'drop-zone'}
      style={onlyWhileDragging && !active ? { visibility: 'hidden' } : undefined}
      data-over={over && active ? '' : undefined}
      onDragOver={allowDrop}
      onDragLeave={() => setOver(false)}
      onDrop={(event) => {
        event.preventDefault()
        setOver(false)
        onDrop()
      }}
    >
      {children}
    </div>
  )
}
