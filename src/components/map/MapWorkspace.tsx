import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import { addItemToCatalogue, sameName } from '../../db/catalogue'
import { createMapHistory } from '../../db/history'
import { addItemToMap, ITEM_COLOR, updateItem, type ItemChanges } from '../../db/items'
import {
  addNote,
  deleteNote,
  growNote,
  moveNote,
  nudgeNote,
  resizeNote,
  setNotesHidden,
  toggleNoteDone,
  type NoteChanges,
  updateNote,
} from '../../db/notes'
import {
  changePlacementFloor,
  movePlacement,
  nudgePlacement,
  placementId,
  placeOnMap,
  removePlacement,
  type Point,
  type Settle,
} from '../../db/placements'
import { applyPlanEdit, type PlanEdit } from '../../db/plan'
import type { CharacterKind } from '../../db/schemas/placement'
import { useDatabase } from '../../hooks/useDatabase'
import { readSetting, useLocalSetting, writeSetting } from '../../hooks/useLocalSetting'
import { useMapData, type MapData } from '../../hooks/useMapData'
import { useWakeLock, wakeLockSupported } from '../../hooks/useWakeLock'
import { NotFoundPage } from '../../pages/NotFoundPage'
import { lastMapKey } from '../../lastMap'
import { paths } from '../../paths'
import {
  directedViewAtom,
  followAtom,
  obeyedViewAtom,
  sessionAtom,
  showToGuestsAtom,
} from '../../state/session'
import { useToast } from '../../state/toasts'
import { sessionDialogAtom, useSessionLabel } from '../session/SessionButton'
import { Icon } from '../ui/Icon'
import { Menu } from '../ui/Menu'
import { confine, confineTo } from './confine'
import { TOOLS, type Tool } from './editTools'
import { FloorRail, type FloorSummary } from './FloorRail'
import { Inspector } from './Inspector'
import { CharacterInspector } from './CharacterInspector'
import { ItemInspector } from './ItemInspector'
import { ItemTray } from './ItemTray'
import type { MapToken } from './drawMap'
import { MapCanvas, type MapCanvasHandle, type MapMode } from './MapCanvas'
import { NoteBar } from './NoteBar'
import { NoteInspector } from './NoteInspector'
import { NotesPanel } from './NotesPanel'
import { mapToCells, resolveFloor, roomsPerFloor, type PlanSelection } from './plan'
import { roomAround } from './planActions'
import { itemKey, labelItems } from './planLabels'
import { revealedTokens } from './reveal'
import { TokenBar } from './TokenBar'
import { TokenTray } from './TokenTray'
import { ToolRail } from './ToolRail'
import type { View } from './view'
import { ZoomControls } from './ZoomControls'

/**
 * Where a map was left on this device: restored the next time it is opened.
 * The floor is shared by both screens of a map. The view is not: they differ in
 * what lies around the map, and at the table the whole floor is the better start.
 */
/** While the guests follow, how often at most they are told where to look, in milliseconds. */
const FOLLOW_INTERVAL = 80

type SavedView = { view: View; size: { width: number; height: number } } | null

const KEY_ZOOM_FACTOR = 1.25
/** From this width on there is room for a panel beside the map. Matches the stylesheet. */
const WIDE = '(min-width: 56rem)'
const isWide = () => window.matchMedia?.(WIDE).matches ?? true

/** What waits to be put on the map: a player or an enemy of the adventure, or a new item by its name. */
type Placeable =
  | { kind: CharacterKind; id: string; name: string; color: string }
  | { kind: 'item'; name: string; color: string }

/**
 * One map, full screen, in one of two forms that share this component but are
 * separate pages:
 *
 * - `run`, for the table: the map, its tokens and its floors. Nothing here can
 *   change the floor plan. A "table view" is for when the players can see the
 *   screen: it hides the list of players, enemies and items, and on the map every
 *   enemy and item that no player shares a room with (see `reveal.ts`), and all notes.
 * - `edit`, for preparing: the drawing tools, an inspector for what is
 *   selected, and the same tokens, so a map can be drawn and populated in one place.
 *   The panel beside the map follows the tool: who and what goes on the map is listed with
 *   the actor tool, the notes with the note tool.
 *   Items are put on the map in either form, by name or as a copy from the catalogue.
 *   Sticky notes are placed, written and deleted here.
 *
 * Both forms tick notes off and hide them, one at a time or all at once, and
 * list them all, so that a hidden one can be shown again.
 *
 * Everything that changes the map goes through its undo history.
 */
export function MapWorkspace({ mode }: { mode: MapMode }) {
  const { adventureId = '', mapId = '' } = useParams()
  const { loading, data } = useMapData(adventureId, mapId)

  if (loading) return null
  if (!data) {
    return (
      <div className="page">
        <main>
          <NotFoundPage />
        </main>
      </div>
    )
  }
  // A screen of its own per map and mode: selection, tools and history start afresh.
  return <LoadedMap key={`${mapId}:${mode}`} mode={mode} data={data} />
}

function LoadedMap({ mode, data }: { mode: MapMode; data: MapData }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const toast = useToast()
  const { adventure, map, characters, items: mapItems, catalogueItems, plan, notes } = data
  const { players, enemies } = data
  const adventureId = adventure.id
  const mapId = map.id
  const editing = mode === 'edit'
  const canvas = useRef<MapCanvasHandle>(null)

  const viewKey = `map-view:${mapId}:${mode}`
  const floorKey = `map-floor:${mapId}`
  // The list of adventures offers to continue where this device left off.
  useEffect(() => writeSetting(lastMapKey(adventureId), mapId), [adventureId, mapId])
  const [saved] = useState(() => {
    const stored = readSetting<SavedView>(viewKey)
    return stored?.view && stored.size ? stored : null
  })
  const [floor, setFloor] = useState(() => readSetting<number>(floorKey) ?? 0)
  const [scale, setScale] = useState(saved?.view.scale ?? 1)
  // An empty map is there to be drawn on; one with rooms is more likely to be adjusted.
  const [tool, setTool] = useState<Tool>(plan.rooms.length === 0 ? 'room' : 'select')
  const [selection, setSelection] = useState<PlanSelection | null>(null)
  const [selectedTokenId, setSelectedTokenId] = useState<string | null>(null)
  const [selectedNoteId, setSelectedNoteId] = useState<string | null>(null)
  const [freshNoteId, setFreshNoteId] = useState<string | null>(null)
  const [placingId, setPlacingId] = useState<string | null>(null)
  /** The name of the item that waits to be placed. There is never both this and `placingId`. */
  const [placingItem, setPlacingItem] = useState<string | null>(null)
  const [notesOpen, setNotesOpen] = useState(true)
  const [actorsOpen, setActorsOpen] = useState(true)
  const [inspectorOpen, setInspectorOpen] = useState(true)
  const [itemsOpen, setItemsOpen] = useState(true)
  const [showNotes, setShowNotes] = useLocalSetting('show-notes', true)
  const [trayOpen, setTrayOpen] = useState(() => !editing && isWide())
  const [tableView, setTableView] = useLocalSetting('table-view', false)
  const [keepAwake, setKeepAwake] = useLocalSetting('keep-awake', true)
  const atTable = !editing && tableView
  const openSession = useSetAtom(sessionDialogAtom)
  const sessionLabel = useSessionLabel()
  useWakeLock(!editing && keepAwake)
  // At the table, whoever and whatever the players may not see is not on the map at all:
  // not painted, not to be grabbed, and not counted on its floor.
  const tokens = atTable ? revealedTokens(plan, data.tokens) : data.tokens
  // Notes are the game master's: never at the table, and while running a session only if wanted.
  const notesOnMap = atTable || (!editing && !showNotes) ? [] : notes.filter((note) => !note.hidden)

  const history = useMemo(() => createMapHistory(db, mapId), [db, mapId])
  const past = useSyncExternalStore(history.subscribe, history.getState)

  // The view is saved a moment after it stops changing, and when the screen is left.
  const latest = useRef<SavedView>(saved)
  const saveTimer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const remember = (view: SavedView) => {
    latest.current = view
    clearTimeout(saveTimer.current)
    saveTimer.current = setTimeout(() => writeSetting(viewKey, latest.current), 250)
  }
  useEffect(
    () => () => {
      clearTimeout(saveTimer.current)
      writeSetting(viewKey, latest.current)
    },
    [viewKey],
  )

  const floorPlan = resolveFloor(plan, floor)
  const items = labelItems(plan, floorPlan, t)
  const selectedItem =
    (editing && selection && items.find((item) => itemKey(item) === itemKey(selection))) || null
  const selectedRoom =
    (selectedItem?.kind === 'room' && floorPlan.rooms.find((r) => r.id === selectedItem.id)) || null
  const selectedToken = tokens.find((token) => token.id === selectedTokenId) ?? null
  const selectedNote = (!atTable && notes.find((note) => note.id === selectedNoteId)) || null
  const selectedMapItem =
    (selectedToken?.kind === 'item' &&
      mapItems.find((item) => item.token.id === selectedToken.id)) ||
    null
  const selectedCharacterId =
    selectedToken && characters.find((character) => character.token?.id === selectedToken.id)?.id
  const selectedPlayer = players.find((player) => player.id === selectedCharacterId)
  const selectedEnemy = enemies.find((enemy) => enemy.id === selectedCharacterId)
  const placing: Placeable | null =
    characters.find((c) => c.id === placingId && !c.token) ??
    (placingItem ? { kind: 'item', name: placingItem, color: ITEM_COLOR } : null)
  const stopPlacing = () => {
    setPlacingId(null)
    setPlacingItem(null)
  }
  const placedCount = characters.filter((character) => character.token).length

  const rooms = roomsPerFloor(plan)
  const floorNumbers = new Set([0, floor, ...rooms.keys(), ...tokens.map((token) => token.floor)])
  const floors: FloorSummary[] = [...floorNumbers].map((number) => ({
    floor: number,
    rooms: rooms.get(number) ?? 0,
    tokens: tokens.filter((token) => token.floor === number),
  }))

  const showFloor = (next: number) => {
    setFloor(next)
    writeSetting(floorKey, next)
  }

  // In a shared session the host can have the guests look at what it looks at:
  // all the time, or once.
  const session = useAtomValue(sessionAtom)
  const hosting = session.role === 'host' && session.adventureId === adventureId
  const following = hosting && session.follow
  const setFollow = useSetAtom(followAtom)
  const showToGuests = useSetAtom(showToGuestsAtom)
  /** Goes up whenever the canvas shows another part of the map. */
  const [viewChanges, setViewChanges] = useState(0)
  const lastTold = useRef(0)
  const showHere = () => {
    const bounds = canvas.current?.visible()
    if (bounds && bounds.width > 0) showToGuests({ mapId, floor, bounds })
  }
  useEffect(() => {
    if (!following) return
    // While the view moves the guests are told a few times a second, and where it came to rest.
    const wait = Math.max(0, FOLLOW_INTERVAL - (Date.now() - lastTold.current))
    const timer = setTimeout(() => {
      lastTold.current = Date.now()
      const bounds = canvas.current?.visible()
      if (bounds && bounds.width > 0) showToGuests({ mapId, floor, bounds })
    }, wait)
    return () => clearTimeout(timer)
  }, [following, mapId, floor, viewChanges, showToGuests])

  // And a guest does as the host says, once each time it is said.
  const directed = useAtomValue(directedViewAtom)
  const [obeyed, setObeyed] = useAtom(obeyedViewAtom)
  const due = directed && directed.number !== obeyed && directed.view.mapId === mapId && directed
  /** The number of what the floor was last taken from. */
  const [floorTaken, setFloorTaken] = useState(0)
  if (due && floorTaken !== due.number) {
    setFloorTaken(due.number)
    setFloor(due.view.floor)
  }
  useEffect(() => {
    if (!due) return
    setObeyed(due.number)
    writeSetting(floorKey, due.view.floor)
    canvas.current?.show(due.view.bounds)
  }, [due, setObeyed, floorKey])

  /** Does something to the map so that it can be undone, and says so if it fails. */
  const run = (label: string, action: () => Promise<unknown>, mergeKey?: string) =>
    void history.run(label, action, mergeKey).catch(() => toast({ message: t('common.failed') }))

  const editLabel = (edit: PlanEdit): string => {
    switch (edit.type) {
      case 'createRoom':
        return t('map.history.roomAdded')
      case 'setRoomRect':
      case 'nudgeRoom':
      case 'growRoom':
        return t('map.history.roomChanged')
      case 'renameRoom':
        return t('map.history.roomRenamed')
      case 'createDoor':
        return t('map.history.doorAdded')
      case 'createHallway':
        return t('map.history.hallwayAdded')
      case 'createStairs':
        return t('map.history.stairsAdded')
      case 'delete': {
        const name = items.find((item) => itemKey(item) === itemKey(edit))?.label ?? ''
        return t('map.history.deleted', { name })
      }
    }
  }
  const applyEdit = (edit: PlanEdit) => {
    const steps = edit.type === 'nudgeRoom' || edit.type === 'growRoom'
    run(
      editLabel(edit),
      () => applyPlanEdit(db, { adventureId, mapId }, edit),
      steps ? `${edit.type}:${edit.id}` : undefined,
    )
  }

  const nameOf = (tokenId: string) => tokens.find((token) => token.id === tokenId)?.name ?? ''
  /** Players stay inside where a floor cannot be left; enemies and items are wherever they are put. */
  const settleFor = (tokenId: string): Settle | undefined =>
    tokens.find((token) => token.id === tokenId)?.kind === 'player'
      ? (onFloor, to) => confine(plan, onFloor, to)
      : undefined
  const place = (what: Placeable, at: Point) => {
    stopPlacing()
    if (what.kind === 'item') {
      // The id is made here, so the item is selected before it has arrived from storage.
      const id = crypto.randomUUID()
      run(t('map.history.tokenPlaced', { name: what.name }), () =>
        addItemToMap(db, { id, adventureId, mapId, name: what.name, at, floor }),
      )
      selectToken(placementId(mapId, id))
      return
    }
    const character = what
    run(t('map.history.tokenPlaced', { name: character.name }), () =>
      placeOnMap(db, {
        adventureId,
        mapId,
        kind: character.kind,
        characterId: character.id,
        at: character.kind === 'player' ? confineTo(floorPlan, at) : at,
        floor,
      }),
    )
  }
  const removeToken = (id: string) => {
    if (id === selectedTokenId) setSelectedTokenId(null)
    run(t('map.history.tokenRemoved', { name: nameOf(id) }), () => removePlacement(db, id))
  }
  const changeTokenFloor = (id: string, by: number) =>
    run(
      t('map.history.tokenFloor', { name: nameOf(id) }),
      () => changePlacementFloor(db, id, by, settleFor(id)),
      `floor:${id}`,
    )

  const selectToken = (id: string | null) => {
    setSelectedTokenId(id)
    if (id) {
      setSelection(null)
      setSelectedNoteId(null)
      stopPlacing()
    }
  }
  const selectItem = (next: PlanSelection | null) => {
    setSelection(next)
    if (next) {
      setSelectedTokenId(null)
      setSelectedNoteId(null)
    }
  }
  const selectNote = (id: string | null) => {
    setSelectedNoteId(id)
    if (id) {
      setSelection(null)
      setSelectedTokenId(null)
      stopPlacing()
    }
  }

  const stickNote = (at: Point) => {
    // The id is made here, so the note is selected before it has arrived from storage.
    const id = crypto.randomUUID()
    run(t('map.history.noteAdded'), () => addNote(db, { id, adventureId, mapId, floor, at }))
    selectNote(id)
    setFreshNoteId(id)
  }
  const changeNote = (id: string, changes: NoteChanges) =>
    run(
      changes.hidden === undefined
        ? t('map.history.noteChanged')
        : t(changes.hidden ? 'map.history.noteHidden' : 'map.history.noteShown'),
      () => updateNote(db, id, changes),
    )
  const growNoteBy = (id: string, by: Point) =>
    run(t('map.history.noteResized'), () => growNote(db, id, by), `grow:${id}`)
  const removeNote = (id: string) => {
    if (id === selectedNoteId) setSelectedNoteId(null)
    run(t('map.history.noteDeleted'), () => deleteNote(db, id))
  }
  const changeItem = (item: { id: string; name: string }, changes: ItemChanges) =>
    run(
      t('map.history.itemChanged', { name: item.name }),
      () => updateItem(db, item.id, changes),
      // A colour is picked by trying several: they are undone as one.
      changes.color ? `item-color:${item.id}` : undefined,
    )
  /** A part of the panel beside the map that folds away under its heading. */
  const fold = (
    heading: string,
    summary: string,
    open: boolean,
    setOpen: (open: boolean) => void,
    content: ReactNode,
  ) => (
    <section className="tray-section" aria-label={heading}>
      <button
        type="button"
        className="disclosure"
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <span>
          <strong>{heading}</strong>
          <small>{summary}</small>
        </span>
        <Icon name={open ? 'chevronUp' : 'chevronDown'} />
      </button>
      {open && content}
    </section>
  )
  /** The selected token's own part of the panel: what it is and has, to be changed right beside the map. */
  const tokenFields = selectedMapItem ? (
    <ItemInspector
      item={selectedMapItem}
      onChange={(changes) => changeItem(selectedMapItem, changes)}
    />
  ) : selectedPlayer ? (
    <CharacterInspector kind="player" character={selectedPlayer} />
  ) : selectedEnemy ? (
    <CharacterInspector
      kind="enemy"
      character={selectedEnemy}
      catalogueItems={catalogueItems}
      drops={editing ? 'edit' : !atTable || selectedEnemy.slain ? 'show' : 'hide'}
    />
  ) : null
  const tokenInspector =
    selectedToken &&
    tokenFields &&
    fold(
      t(`map.tray.${selectedToken.kind}`),
      selectedToken.name,
      inspectorOpen,
      setInspectorOpen,
      tokenFields,
    )
  /** While running a session its place is kept, small, and says what would fill it. */
  const nothingSelected = (
    <section className="inspector inspector-empty" aria-label={t('map.inspector.label')}>
      <p>{t('map.inspector.empty.actor')}</p>
    </section>
  )
  /** What marks the selected token as done with: slain for an enemy, picked up for an item. */
  const flagOf = (token: MapToken) => {
    if (token.kind === 'item') {
      const item = mapItems.find((item) => item.token.id === token.id)
      return (
        item && {
          label: t('items.pickedUp'),
          set: !!item.pickedUp,
          onToggle: () => void changeItem(item, { pickedUp: !item.pickedUp }),
        }
      )
    }
    const enemy =
      token.kind === 'enemy' && characters.find((character) => character.token?.id === token.id)
    return enemy
      ? {
          label: t('enemies.slain'),
          set: !!enemy.faded,
          // Not part of the map's history: an enemy belongs to the adventure, not to this map.
          onToggle: () => void db.enemies.update(enemy.id, { slain: !enemy.faded }),
        }
      : undefined
  }
  const inCatalogue = (name: string) => catalogueItems.some((entry) => sameName(entry.name, name))
  const addToCatalogue = (name: string) =>
    void addItemToCatalogue(db, name).then(
      () => toast({ message: t('map.token.addedToCatalogue', { name }), key: 'catalogue' }),
      () => toast({ message: t('common.failed') }),
    )
  const chooseTool = (next: Tool) => {
    canvas.current?.cancelGesture()
    stopPlacing()
    setTool(next)
  }

  const undo = async () => {
    const entry = await history.undo()
    if (entry) toast({ message: t('map.history.undone', { what: entry.label }), key: 'history' })
  }
  const redo = async () => {
    const entry = await history.redo()
    if (entry) toast({ message: t('map.history.redone', { what: entry.label }), key: 'history' })
  }

  // Keys that work wherever the focus is on this screen, except while typing or in a menu.
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null
      const typing = !!target?.closest('input, textarea, select, [role="menu"]')
      const key = event.key.toLowerCase()
      if (event.ctrlKey || event.metaKey) {
        // In a text field these keys belong to the field.
        if (typing || (key !== 'z' && key !== 'y')) return
        event.preventDefault()
        void (key === 'y' || event.shiftKey ? redo() : undo())
        return
      }
      if (event.altKey || typing) return

      if (key === 'escape') {
        // Abandons what is being drawn, or else lets go of whatever is picked.
        if (canvas.current?.cancelGesture()) return
        if (placing) stopPlacing()
        else if (selectedTokenId) setSelectedTokenId(null)
        else if (selectedNoteId) setSelectedNoteId(null)
        else setSelection(null)
      } else if (editing && TOOLS[Number(key) - 1]) chooseTool(TOOLS[Number(key) - 1]!)
      else if (key === 'f') canvas.current?.fit()
      else if (key === '+' || key === '=') canvas.current?.zoomBy(KEY_ZOOM_FACTOR)
      else if (key === '-') canvas.current?.zoomBy(1 / KEY_ZOOM_FACTOR)
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  })

  const lastDone = past.undo.at(-1)
  const lastUndone = past.redo.at(-1)
  const tray = (
    <TokenTray
      adventureId={adventureId}
      characters={characters}
      floor={floor}
      placingId={placing && placing.kind !== 'item' ? placing.id : null}
      onPick={(character) => {
        setPlacingItem(null)
        setPlacingId(character?.id ?? null)
        setSelectedTokenId(null)
      }}
      onDrop={(character, client) => {
        // Dropping anywhere but on the canvas cancels the drag.
        const at = canvas.current?.clientToMap(client)
        if (at) place(character, at)
      }}
      onLocate={(character) => {
        const token = character.token!
        showFloor(token.floor)
        canvas.current?.centerOn(token)
        selectToken(token.id)
      }}
    />
  )

  const itemTray = (
    <ItemTray
      catalogue={catalogueItems}
      items={mapItems}
      floor={floor}
      placingName={placingItem}
      onPick={(name) => {
        setPlacingId(null)
        setPlacingItem(name)
        setSelectedTokenId(null)
      }}
      onDrop={(name, client) => {
        const at = canvas.current?.clientToMap(client)
        if (at) place({ kind: 'item', name, color: ITEM_COLOR }, at)
      }}
      onLocate={({ token }) => {
        showFloor(token.floor)
        canvas.current?.centerOn(token)
        selectToken(token.id)
      }}
    />
  )

  const actorsSection = fold(
    t('map.tray.heading'),
    t('map.tray.summary', { placed: placedCount, total: characters.length }),
    actorsOpen,
    setActorsOpen,
    tray,
  )
  const itemsSection = fold(
    t('map.items.heading'),
    t('map.items.summary', { count: mapItems.length }),
    itemsOpen,
    setItemsOpen,
    itemTray,
  )
  const notesSection = fold(
    t('map.notes.heading'),
    t('map.notes.summary', {
      open: notes.filter((note) => !note.done).length,
      hidden: notes.filter((note) => note.hidden).length,
    }),
    notesOpen,
    setNotesOpen,
    <NotesPanel
      notes={notes}
      floor={floor}
      selectedId={selectedNote?.id ?? null}
      onLocate={(note) => {
        showFloor(note.floor)
        canvas.current?.centerOn({ x: note.x + note.width / 2, y: note.y + note.height / 2 })
        selectNote(note.id)
      }}
      onSetDone={(note, done) => changeNote(note.id, { done })}
      onSetHidden={(note, hidden) => changeNote(note.id, { hidden })}
      onSetAllHidden={(hidden) =>
        run(t(hidden ? 'map.history.notesHidden' : 'map.history.notesShown'), () =>
          setNotesHidden(
            db,
            notes.filter((note) => note.hidden !== hidden).map((note) => note.id),
            hidden,
          ),
        )
      }
      onAdd={editing ? () => stickNote(canvas.current!.center()) : undefined}
      onSwitchOn={editing || showNotes ? undefined : () => setShowNotes(true)}
    />,
  )

  return (
    <div className="map-screen" data-mode={mode} data-table={atTable ? '' : undefined}>
      <header className="map-bar">
        {!atTable && (
          <Link className="map-back" to={paths.adventure(adventureId)}>
            <Icon name="back" />
            <span>{adventure.name}</span>
          </Link>
        )}
        <h1>{map.name}</h1>
        {editing ? (
          <span className="badge">{t('map.bar.editing')}</span>
        ) : (
          <span className="map-bar-floor">{t('map.floor.name', { number: floor })}</span>
        )}
        <span className="spacer" />
        <button
          type="button"
          className="labelled"
          disabled={!lastDone}
          aria-description={lastDone?.label}
          title={lastDone?.label}
          onClick={() => void undo()}
        >
          <Icon name="undo" />
          <span>{t('map.bar.undo')}</span>
        </button>
        {editing && (
          <button
            type="button"
            className="labelled"
            disabled={!lastUndone}
            aria-description={lastUndone?.label}
            title={lastUndone?.label}
            onClick={() => void redo()}
          >
            <Icon name="redo" />
            <span>{t('map.bar.redo')}</span>
          </button>
        )}
        {editing ? (
          <Link className="button primary labelled" to={paths.map(adventureId, mapId)}>
            <Icon name="play" />
            <span>{t('map.bar.run')}</span>
          </Link>
        ) : atTable ? (
          <button type="button" onClick={() => setTableView(false)}>
            {t('map.bar.exitTableView')}
          </button>
        ) : (
          <>
            <button
              type="button"
              className="labelled"
              aria-pressed={trayOpen}
              onClick={() => setTrayOpen(!trayOpen)}
            >
              <Icon name="tokens" />
              <span>{t('map.tray.heading')}</span>
            </button>
            <Menu label={t('map.bar.more')} button={<Icon name="more" />}>
              <Link role="menuitem" to={paths.mapEdit(adventureId, mapId)}>
                {t('map.bar.editMap')}
              </Link>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={false}
                onClick={() => {
                  setTableView(true)
                  stopPlacing()
                }}
              >
                {t('map.bar.tableView')}
                <small>{t('map.bar.tableViewHint')}</small>
              </button>
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={showNotes}
                onClick={() => setShowNotes(!showNotes)}
              >
                {t('map.bar.showNotes')}
              </button>
              <button type="button" role="menuitem" onClick={() => openSession(true)}>
                {sessionLabel}
              </button>
              {hosting && (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={following}
                  onClick={() => setFollow(!following)}
                >
                  {t('session.follow.label')}
                  <small>{t('session.follow.hint')}</small>
                </button>
              )}
              {hosting && !following && (
                <button type="button" role="menuitem" onClick={showHere}>
                  {t('session.follow.once')}
                </button>
              )}
              {wakeLockSupported && (
                <button
                  type="button"
                  role="menuitemcheckbox"
                  aria-checked={keepAwake}
                  onClick={() => setKeepAwake(!keepAwake)}
                >
                  {t('map.bar.keepAwake')}
                </button>
              )}
            </Menu>
          </>
        )}
      </header>

      <div className="map-body">
        {editing && <ToolRail tool={tool} onChange={chooseTool} />}

        <MapCanvas
          ref={canvas}
          mode={mode}
          tool={tool}
          onToolChange={chooseTool}
          floor={floor}
          onFloorChange={showFloor}
          plan={plan}
          onEdit={applyEdit}
          selection={selection}
          onSelectionChange={selectItem}
          tokens={tokens}
          selectedTokenId={selectedToken?.id ?? null}
          onSelectToken={selectToken}
          placing={!!placing}
          onPlaceAt={(at) => placing && place(placing, at)}
          onMoveToken={(id, to) =>
            run(t('map.history.tokenMoved', { name: nameOf(id) }), () => movePlacement(db, id, to))
          }
          onNudgeToken={(id, by) =>
            run(
              t('map.history.tokenMoved', { name: nameOf(id) }),
              () => nudgePlacement(db, id, by, settleFor(id)),
              `nudge:${id}`,
            )
          }
          onRemoveToken={removeToken}
          onChangeTokenFloor={changeTokenFloor}
          notes={notesOnMap}
          selectedNoteId={selectedNote?.id ?? null}
          onSelectNote={selectNote}
          onAddNote={stickNote}
          onMoveNote={(id, to) => run(t('map.history.noteMoved'), () => moveNote(db, id, to))}
          onNudgeNote={(id, by) =>
            run(t('map.history.noteMoved'), () => nudgeNote(db, id, by), `nudge:${id}`)
          }
          onDeleteNote={removeNote}
          onToggleNoteDone={(id) => run(t('map.history.noteChanged'), () => toggleNoteDone(db, id))}
          onResizeNote={(id, size) =>
            run(t('map.history.noteResized'), () => resizeNote(db, id, size))
          }
          onGrowNote={growNoteBy}
          initialView={saved}
          onViewChange={(view, shownScale, size) => {
            setScale(shownScale)
            setViewChanges((count) => count + 1)
            remember(view && { view, size })
          }}
        >
          <div className="map-overlay">
            <FloorRail floors={floors} current={floor} onChange={showFloor} canAdd={editing} />
            {placing && (
              <div className="map-banner" role="status">
                <span
                  className="swatch"
                  data-kind={placing.kind}
                  style={{ backgroundColor: placing.color }}
                  aria-hidden="true"
                />
                <span>{t('map.placing.prompt', { name: placing.name })}</span>
                <button type="button" onClick={() => place(placing, canvas.current!.center())}>
                  {t('map.placing.center')}
                </button>
                <button type="button" onClick={stopPlacing}>
                  {t('common.cancel')}
                </button>
              </div>
            )}
            {selectedToken && (
              <TokenBar
                token={selectedToken}
                floor={floor}
                onChangeFloor={(by) => changeTokenFloor(selectedToken.id, by)}
                onShowFloor={showFloor}
                onRemove={() => removeToken(selectedToken.id)}
                onDeselect={() => setSelectedTokenId(null)}
                flag={flagOf(selectedToken) || undefined}
                catalogue={
                  selectedToken.kind === 'item'
                    ? {
                        has: inCatalogue(selectedToken.name),
                        onAdd: () => addToCatalogue(selectedToken.name),
                      }
                    : undefined
                }
              />
            )}
            {selectedNote && !editing && (
              <NoteBar
                note={selectedNote}
                onSetDone={(done) => changeNote(selectedNote.id, { done })}
                onSetHidden={(hidden) => changeNote(selectedNote.id, { hidden })}
                onDeselect={() => setSelectedNoteId(null)}
              />
            )}
            <ZoomControls
              scale={scale}
              onZoom={(factor) => canvas.current?.zoomBy(factor)}
              onFit={() => canvas.current?.fit()}
            />
          </div>
        </MapCanvas>

        {editing ? (
          <aside className="map-side" aria-label={t('map.edit.panel')}>
            {selectedNote ? (
              <NoteInspector
                note={selectedNote}
                fresh={selectedNote.id === freshNoteId}
                onChange={(changes) => changeNote(selectedNote.id, changes)}
                onGrow={(by) => growNoteBy(selectedNote.id, by)}
                onDelete={() => removeNote(selectedNote.id)}
              />
            ) : tokenInspector ? (
              tokenInspector
            ) : (
              <Inspector
                tool={tool}
                item={selectedItem}
                room={selectedRoom}
                floorPlan={floorPlan}
                onEdit={applyEdit}
                onRefuse={(message) => toast({ message, key: 'refused' })}
                onAddRoom={
                  tool === 'actor' || tool === 'note'
                    ? undefined
                    : () => applyEdit(roomAround(mapToCells(canvas.current!.center()), floor))
                }
              />
            )}
            {tool === 'actor' && actorsSection}
            {tool === 'actor' && itemsSection}
            {tool === 'note' && notesSection}
          </aside>
        ) : atTable ? (
          // The lists stay hidden from the players; what is selected can still be changed.
          // With nothing selected the map has the screen to itself.
          tokenInspector && (
            <aside className="map-side" aria-label={t('map.inspector.label')}>
              {tokenInspector}
            </aside>
          )
        ) : (
          // With the lists closed, what is selected still shows what it has: its
          // values belong to it, wherever it was picked, on the map or in a list.
          (trayOpen || tokenInspector) && (
            <aside
              className="map-side"
              aria-label={trayOpen ? t('map.tray.heading') : t('map.inspector.label')}
            >
              {tokenInspector || nothingSelected}
              {trayOpen && actorsSection}
              {trayOpen && itemsSection}
              {trayOpen && notesSection}
            </aside>
          )
        )}
      </div>
    </div>
  )
}
