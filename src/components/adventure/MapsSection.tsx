import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { deleteMap, renameMap } from '../../db/maps'
import type { MapDocType } from '../../db/schemas/map'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { useDeleteWithUndo } from '../../hooks/useDeleteWithUndo'
import { paths } from '../../paths'
import { AddByNameForm } from '../AddByNameForm'
import { MapPreview } from '../map/MapPreview'
import { planOf, resolveFloor, roomsPerFloor, type Plan } from '../map/plan'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { EditableName } from '../ui/EditableName'
import { Icon } from '../ui/Icon'
import { Menu } from '../ui/Menu'

type Token = { x: number; y: number; floor: number; color: string }

/** The maps of an adventure: what a session is run on, so they come first and largest. */
export function MapsSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const ofAdventure = [adventureId]
  const maps = useLiveRows(
    (db) => db.maps.where('adventureId').equals(adventureId).sortBy('name'),
    ofAdventure,
  )
  const rooms = useLiveRows(
    (db) => db.rooms.where('adventureId').equals(adventureId).toArray(),
    ofAdventure,
  )
  const connections = useLiveRows(
    (db) => db.connections.where('adventureId').equals(adventureId).toArray(),
    ofAdventure,
  )
  const placements = useLiveRows(
    (db) => db.placements.where('adventureId').equals(adventureId).toArray(),
    ofAdventure,
  )
  const players = useLiveRows(
    (db) => db.players.where('adventureId').equals(adventureId).toArray(),
    ofAdventure,
  )
  const enemies = useLiveRows(
    (db) => db.enemies.where('adventureId').equals(adventureId).toArray(),
    ofAdventure,
  )
  const items = useLiveRows(
    (db) => db.items.where('adventureId').equals(adventureId).toArray(),
    ofAdventure,
  )
  const colors = new Map([...players, ...enemies, ...items].map(({ id, color }) => [id, color]))

  return (
    <section aria-labelledby="maps-heading">
      <h3 id="maps-heading">{t('maps.heading')}</h3>
      {maps.length === 0 ? (
        <p className="hint">{t('maps.empty')}</p>
      ) : (
        <ul className="cards map-cards">
          {maps.map((map) => (
            <MapCard
              key={map.id}
              map={map}
              plan={planOf(
                rooms.filter((room) => room.mapId === map.id),
                connections.filter((connection) => connection.mapId === map.id),
              )}
              tokens={placements
                .filter((placement) => placement.mapId === map.id)
                .map(({ x, y, floor, characterId }) => ({
                  x,
                  y,
                  floor,
                  color: colors.get(characterId) ?? 'gray',
                }))}
            />
          ))}
        </ul>
      )}
      <AddByNameForm
        label={t('maps.new')}
        submitLabel={t('maps.add')}
        onAdd={(name) =>
          db.maps.add({
            id: crypto.randomUUID(),
            adventureId,
            name,
            createdAt: new Date().toISOString(),
          })
        }
      />
    </section>
  )
}

function MapCard({ map, plan, tokens }: { map: MapDocType; plan: Plan; tokens: Token[] }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const deleteWithUndo = useDeleteWithUndo()
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { id, adventureId, name } = map

  const floors = roomsPerFloor(plan)
  // The floor a map starts on, or if nothing is drawn there, the lowest that has rooms.
  const shownFloor = floors.has(0) || floors.size === 0 ? 0 : Math.min(...floors.keys())
  const counts = { rooms: plan.rooms.length, floors: floors.size, tokens: tokens.length }

  const remove = () => deleteWithUndo(name, () => deleteMap(db, id))

  return (
    <li className="card map-card">
      <MapPreview
        plan={resolveFloor(plan, shownFloor)}
        tokens={tokens.filter((token) => token.floor === shownFloor)}
      />
      <div className="card-body">
        <div className="card-title">
          <EditableName
            name={name}
            editing={renaming}
            onEditingChange={setRenaming}
            onRename={(next) => renameMap(db, id, next)}
          >
            <Link className="card-name" to={paths.map(adventureId, id)}>
              {name}
            </Link>
          </EditableName>
          <Menu label={t('common.more', { name })} button={<Icon name="more" />}>
            <button type="button" role="menuitem" onClick={() => setRenaming(true)}>
              {t('common.renameAction')}
            </button>
            <button
              type="button"
              role="menuitem"
              className="danger"
              // An empty map is deleted without a question: there is nothing to lose with it.
              onClick={() =>
                counts.rooms + counts.tokens > 0 ? setConfirming(true) : void remove()
              }
            >
              {t('common.deleteAction')}
            </button>
          </Menu>
        </div>
        <p className="card-meta">
          {counts.rooms === 0 ? t('maps.nothingDrawn') : t('maps.summary', counts)}
        </p>
        <div className="button-row">
          <Link
            className="button primary labelled"
            to={paths.map(adventureId, id)}
            aria-label={t('maps.runNamed', { name })}
          >
            <Icon name="play" />
            <span>{t('maps.run')}</span>
          </Link>
          <Link
            className="button"
            to={paths.mapEdit(adventureId, id)}
            aria-label={t('maps.editNamed', { name })}
          >
            {t('maps.edit')}
          </Link>
        </div>
      </div>
      {confirming && (
        <ConfirmDialog
          title={t('maps.confirmDelete.title', { name })}
          confirmLabel={t('common.delete', { name })}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            void remove()
          }}
        >
          <p>{t('maps.confirmDelete.body', counts)}</p>
          <p>{t('adventures.confirmDelete.undoHint')}</p>
        </ConfirmDialog>
      )}
    </li>
  )
}
