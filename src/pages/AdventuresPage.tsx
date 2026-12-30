import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useNavigate } from 'react-router'
import { AddByNameForm } from '../components/AddByNameForm'
import { MapPreview } from '../components/map/MapPreview'
import { planOf, resolveFloor, roomsPerFloor, type FloorPlan } from '../components/map/plan'
import { ConfirmDialog } from '../components/ui/ConfirmDialog'
import { EditableName } from '../components/ui/EditableName'
import { Icon } from '../components/ui/Icon'
import { Menu } from '../components/ui/Menu'
import { deleteAdventure, renameAdventure } from '../db/adventures'
import { createSampleAdventure } from '../db/sample'
import type { AdventureDocType } from '../db/schemas/adventure'
import { useDatabase, useLiveRow, useLiveRows } from '../hooks/useDatabase'
import { useDeleteWithUndo } from '../hooks/useDeleteWithUndo'
import { readSetting } from '../hooks/useLocalSetting'
import { lastMapKey } from '../lastMap'
import { paths } from '../paths'

const NO_TOKENS: never[] = []

/** `/` — all adventures. */
export function AdventuresPage() {
  const { t } = useTranslation()
  const db = useDatabase()
  const navigate = useNavigate()
  const { result: adventures = [], loading } = useLiveRow(
    (db) => db.adventures.orderBy('name').toArray(),
    [],
  )
  // Few enough to count here: a game master has a handful of adventures, not thousands.
  const maps = useLiveRows((db) => db.maps.toArray(), [])
  const players = useLiveRows((db) => db.players.toArray(), [])
  const enemies = useLiveRows((db) => db.enemies.toArray(), [])
  const rooms = useLiveRows((db) => db.rooms.toArray(), [])
  const connections = useLiveRows((db) => db.connections.toArray(), [])

  const countsOf = (adventureId: string) => {
    const of = (rows: { adventureId: string }[]) =>
      rows.filter((row) => row.adventureId === adventureId).length
    return { maps: of(maps), players: of(players), enemies: of(enemies) }
  }

  const lastMapOf = (adventureId: string) =>
    maps.find(
      (map) =>
        map.adventureId === adventureId && map.id === readSetting<string>(lastMapKey(adventureId)),
    )
  /** What an adventure is recognised by: the map that was open last, or else its first. */
  const planFor = (adventureId: string): FloorPlan => {
    const map = lastMapOf(adventureId) ?? maps.find((map) => map.adventureId === adventureId)
    const plan = planOf(
      rooms.filter((room) => room.mapId === map?.id),
      connections.filter((connection) => connection.mapId === map?.id),
    )
    const floors = roomsPerFloor(plan)
    return resolveFloor(plan, floors.has(0) || floors.size === 0 ? 0 : Math.min(...floors.keys()))
  }

  const addForm = (
    <AddByNameForm
      label={t('adventures.new')}
      submitLabel={t('adventures.add')}
      onAdd={(name) =>
        db.adventures.add({
          id: crypto.randomUUID(),
          name,
          createdAt: new Date().toISOString(),
        })
      }
    />
  )

  async function addSample() {
    const data = 'adventures.sampleData'
    const { adventureId } = await createSampleAdventure(db, {
      adventure: t(`${data}.adventure`),
      map: t(`${data}.map`),
      players: [t(`${data}.player1`), t(`${data}.player2`), t(`${data}.player3`)],
      enemyType: t(`${data}.enemyType`),
      enemy: (number) => t(`${data}.enemy`, { number }),
      group: t(`${data}.group`),
      rooms: [t(`${data}.room1`), t(`${data}.room2`), t(`${data}.room3`), t(`${data}.room4`)],
    })
    await navigate(paths.adventure(adventureId))
  }

  // Nothing is said about there being no adventures before that is known.
  if (loading) return null

  if (adventures.length === 0) {
    return (
      <section aria-labelledby="adventures-heading" className="first-run">
        <h2 id="adventures-heading">{t('adventures.welcome')}</h2>
        <p>{t('adventures.intro')}</p>
        <p>{t('adventures.empty')}</p>
        <div className="first-run-sample">
          <button type="button" className="primary" onClick={() => void addSample()}>
            {t('adventures.sample')}
          </button>
          <small>{t('adventures.sampleHint')}</small>
        </div>
        <p>{t('adventures.orOwn')}</p>
        {addForm}
      </section>
    )
  }

  return (
    <section aria-labelledby="adventures-heading">
      <div className="page-head">
        <h2 id="adventures-heading">{t('adventures.heading')}</h2>
        {addForm}
      </div>
      <ul className="cards">
        {adventures.map((adventure) => (
          <AdventureCard
            key={adventure.id}
            adventure={adventure}
            counts={countsOf(adventure.id)}
            lastMap={lastMapOf(adventure.id)}
            plan={planFor(adventure.id)}
          />
        ))}
      </ul>
    </section>
  )
}

type AdventureCardProps = {
  adventure: AdventureDocType
  counts: { maps: number; players: number; enemies: number }
  /** The map that was open last on this device, if it still exists. */
  lastMap: { id: string; name: string } | undefined
  /** The floor that is shown as its picture. */
  plan: FloorPlan
}

function AdventureCard({ adventure, counts, lastMap, plan }: AdventureCardProps) {
  const { t } = useTranslation()
  const db = useDatabase()
  const deleteWithUndo = useDeleteWithUndo()
  const [renaming, setRenaming] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const { id, name } = adventure

  return (
    <li className="card">
      <MapPreview plan={plan} tokens={NO_TOKENS} />
      <div className="card-title">
        <EditableName
          name={name}
          editing={renaming}
          onEditingChange={setRenaming}
          onRename={(next) => renameAdventure(db, id, next)}
        >
          <Link className="card-name" to={paths.adventure(id)}>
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
            onClick={() => setConfirming(true)}
          >
            {t('common.deleteAction')}
          </button>
        </Menu>
      </div>
      <p className="card-meta">{t('adventures.counts', counts)}</p>
      {lastMap && (
        <Link className="button primary labelled" to={paths.map(id, lastMap.id)}>
          <Icon name="play" />
          <span>{t('adventures.continue', { map: lastMap.name })}</span>
        </Link>
      )}
      {confirming && (
        <ConfirmDialog
          title={t('adventures.confirmDelete.title', { name })}
          confirmLabel={t('common.delete', { name })}
          onCancel={() => setConfirming(false)}
          onConfirm={() => {
            setConfirming(false)
            void deleteWithUndo(name, () => deleteAdventure(db, id))
          }}
        >
          <p>{t('adventures.confirmDelete.body', counts)}</p>
          <p>{t('adventures.confirmDelete.undoHint')}</p>
        </ConfirmDialog>
      )}
    </li>
  )
}
