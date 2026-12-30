import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { deleteMap, renameMap } from '../../db/maps'
import type { MapDocType } from '../../db/schemas/map'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { useDeleteWithUndo } from '../../hooks/useDeleteWithUndo'
import { readSetting } from '../../hooks/useLocalSetting'
import { lastMapKey } from '../../lastMap'
import { paths } from '../../paths'
import { AddByNameForm } from '../AddByNameForm'
import { MapPreview } from '../map/MapPreview'
import { planOf, resolveFloor, roomsPerFloor, type Plan } from '../map/plan'
import { ConfirmDialog } from '../ui/ConfirmDialog'
import { EditableName } from '../ui/EditableName'
import { Icon } from '../ui/Icon'
import { Menu } from '../ui/Menu'
import { LaneHeader } from './LaneHeader'

type Token = { x: number; y: number; floor: number; color: string }

type MapsSectionProps = {
  adventureId: string
  /**
   * For a phone, which is held to run a session rather than to prepare one: one
   * map at a time across the screen, swiped along, with the button that starts
   * the session at the bottom and everything else behind a menu.
   */
  gallery?: boolean
}

/** The maps of an adventure: what a session is run on, so they come first and largest. */
export function MapsSection({ adventureId, gallery }: MapsSectionProps) {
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

  const addForm = (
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
  )

  const cards = maps.map((map) => (
    <MapCard
      key={map.id}
      map={map}
      gallery={gallery}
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
  ))

  if (gallery) {
    return (
      <section aria-labelledby="maps-heading" className="lane lane-main gallery">
        <h2 id="maps-heading" className="visually-hidden">
          {t('maps.heading')}
        </h2>
        <Slides
          names={maps.map((map) => map.name)}
          // Back from a map, it is that map one comes back to.
          start={maps.findIndex((map) => map.id === readSetting<string>(lastMapKey(adventureId)))}
        >
          {cards}
          {/* The last one: for the map that is not there yet, and the way to everyone on them. */}
          <li className="card slide-add">
            {maps.length === 0 && <p className="hint">{t('maps.empty')}</p>}
            {addForm}
            <Link className="button" to={paths.adventureActors(adventureId)}>
              {t('maps.actors')}
            </Link>
          </li>
        </Slides>
      </section>
    )
  }

  return (
    <section aria-labelledby="maps-heading" className="lane lane-main">
      <LaneHeader id="maps-heading" title={t('maps.heading')} count={maps.length}>
        {addForm}
      </LaneHeader>
      <div className="lane-body">
        {maps.length === 0 ? (
          <p className="hint">{t('maps.empty')}</p>
        ) : (
          <ul className="cards">{cards}</ul>
        )}
      </div>
    </section>
  )
}

/**
 * Slides side by side, one across the screen at a time. Swiping moves along
 * them; the dots below say where one is, and lead to each map by name.
 */
type SlidesProps = {
  /** The maps by name, in the order of their slides. */
  names: string[]
  /** The slide to open on; the first, if there is none of that number. */
  start: number
  children: ReactNode
}

function Slides({ names, start, children }: SlidesProps) {
  const { t } = useTranslation()
  const list = useRef<HTMLUListElement>(null)
  const [index, setIndex] = useState(0)
  const count = names.length + 1

  // The maps arrive from storage after the first paint. Once they are there, the
  // list is put where it should open, before anyone has seen it anywhere else.
  const placed = useRef(false)
  useLayoutEffect(() => {
    const element = list.current
    if (placed.current || !element || names.length === 0) return
    placed.current = true
    const at = Math.max(start, 0)
    element.scrollLeft = at * element.clientWidth
    setIndex(at)
  }, [names.length, start])

  const show = (next: number) => {
    const element = list.current
    element?.scrollTo?.({ left: next * element.clientWidth, behavior: 'smooth' })
  }

  return (
    <>
      <ul
        ref={list}
        className="slides"
        onScroll={(event) => {
          const { scrollLeft, clientWidth } = event.currentTarget
          if (clientWidth > 0) setIndex(Math.round(scrollLeft / clientWidth))
        }}
      >
        {children}
      </ul>
      {count > 1 && (
        <div
          className="slide-dots"
          role="group"
          aria-label={t('maps.position', {
            number: Math.min(index + 1, names.length),
            count: names.length,
          })}
        >
          {[...names, t('maps.new')].map((name, at) => (
            <button
              // Names can repeat; places cannot.
              key={at}
              type="button"
              aria-label={at < names.length ? t('maps.showMap', { name }) : name}
              aria-current={at === index || undefined}
              onClick={() => show(at)}
            />
          ))}
        </div>
      )}
    </>
  )
}

type MapCardProps = { map: MapDocType; plan: Plan; tokens: Token[]; gallery?: boolean }

function MapCard({ map, plan, tokens, gallery }: MapCardProps) {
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

  const menu = (
    <Menu label={t('common.more', { name })} button={<Icon name="more" />}>
      {gallery && (
        <>
          <Link role="menuitem" to={paths.mapEdit(adventureId, id)}>
            {t('maps.edit')}
          </Link>
          <Link role="menuitem" to={paths.adventureActors(adventureId)}>
            {t('maps.actors')}
          </Link>
        </>
      )}
      <button type="button" role="menuitem" onClick={() => setRenaming(true)}>
        {t('common.renameAction')}
      </button>
      <button
        type="button"
        role="menuitem"
        className="danger"
        // An empty map is deleted without a question: there is nothing to lose with it.
        onClick={() => (counts.rooms + counts.tokens > 0 ? setConfirming(true) : void remove())}
      >
        {t('common.deleteAction')}
      </button>
    </Menu>
  )

  return (
    <li className="card">
      <MapPreview
        plan={resolveFloor(plan, shownFloor)}
        tokens={tokens.filter((token) => token.floor === shownFloor)}
        // A phone is held upright: there the picture gets the height that a card has not.
        {...(gallery && { width: 360, height: 400 })}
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
          {!gallery && menu}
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
          {gallery ? (
            menu
          ) : (
            <Link
              className="button"
              to={paths.mapEdit(adventureId, id)}
              aria-label={t('maps.editNamed', { name })}
            >
              {t('maps.edit')}
            </Link>
          )}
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
