import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type Ref,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { CellRect, PlanEdit } from '../../db/plan'
import { GRID_SIZE, type Point } from '../../db/placements'
import { drawMap, tokenAt, type MapToken } from './drawMap'
import {
  beginGesture,
  draftOf,
  endGesture,
  moveGesture,
  TOOLS,
  type EditContext,
  type EditGesture,
  type PlanDraft,
  type Tool,
} from './editTools'
import {
  itemAt,
  mapToCells,
  resizeHandleAt,
  resolveFloor,
  sameRect,
  type Plan,
  type PlanSelection,
} from './plan'
import { INITIAL_VIEW, panBy, screenToMap, zoomAt, type View } from './view'

export type MapCanvasHandle = {
  /**
   * Converts a position in the window (`clientX`/`clientY`) to map coordinates.
   * @returns null if that position is not over the canvas.
   */
  clientToMap(client: Point): Point | null
}

type MapCanvasProps = {
  /** The floor of the map that is shown. */
  floor: number
  onFloorChange: (floor: number) => void
  /** The rooms, doors, hallways and stairs of all floors. */
  plan: Plan
  /** The floor plan was changed in edit mode. */
  onEdit: (edit: PlanEdit) => void
  /** The tokens on all floors. */
  tokens: MapToken[]
  /** A token was dragged to a new position. */
  onMoveToken: (id: string, to: Point) => void
  /** A token was moved by a step with the keyboard. */
  onNudgeToken: (id: string, by: Point) => void
  /** A token was dragged into the trash area. */
  onRemoveToken: (id: string) => void
  /** A token was sent `by` floors up (or, if negative, down). */
  onChangeTokenFloor: (id: string, by: number) => void
  ref?: Ref<MapCanvasHandle>
}

const BUTTON_ZOOM_FACTOR = 1.25
const ARROW_KEYS: Record<string, Point> = {
  ArrowLeft: { x: -GRID_SIZE, y: 0 },
  ArrowRight: { x: GRID_SIZE, y: 0 },
  ArrowUp: { x: 0, y: -GRID_SIZE },
  ArrowDown: { x: 0, y: GRID_SIZE },
}

const FLOOR_KEYS: Record<string, number> = { PageUp: 1, PageDown: -1 }
/** How close, in screen pixels, the pointer has to be to a wall or door to grab it. */
const GRAB_REACH = 8

/** What the pointers on the canvas are currently doing. */
type Gesture =
  | { type: 'pan' }
  | { type: 'pinch' }
  | { type: 'token'; id: string; grabbedAt: Point; origin: Point; moved: boolean }
  /** A tool of the edit mode is at work; see `editGesture`. */
  | { type: 'edit' }

/** A token position that is shown instead of the stored one, during and just after a drag. */
type Override = { id: string; position: Point; storedWhenGrabbed: Point }

/** The same for a room that was moved or resized. */
type RoomOverride = { id: string; rect: CellRect; storedWhenGrabbed: CellRect }

/** Where a dragged token can be dropped to do something other than move it. */
type DropZone = 'trash' | 'floorUp' | 'floorDown'
const DROP_ZONES = ['floorDown', 'trash', 'floorUp'] as const

const itemKey = (item: PlanSelection) => `${item.kind}:${item.id}`

/**
 * An endless, zoomable map drawn on a `<canvas>`: a grid with tokens on it.
 * Zooming scales the grid and the distances between tokens, not the tokens.
 *
 * - Drag the background to pan; wheel, pinch or the buttons to zoom.
 * - Drag a token to move it freely (tokens do not snap to the grid), or focus
 *   it and use the arrow keys.
 * - While a token is dragged, drop areas appear: one takes the token off the
 *   map, the others send it a floor up or down.
 * - A map has floors, of which one is shown. Rooms, doors, hallways and stairs
 *   are painted under the tokens.
 * - In edit mode the pointer works on the floor plan instead of the tokens;
 *   the gestures are in `editTools.ts`. Rooms and what connects them snap to
 *   the grid. Dragging pans only where the current tool has nothing to do, and
 *   always with the middle mouse button or two fingers.
 *
 * What is painted is invisible to assistive technology and the keyboard, so
 * every token also exists as a button inside the canvas element, and in edit
 * mode so does every room, door, hallway and stairs. Those buttons are never
 * displayed; they carry focus, the name and the keys.
 */
export function MapCanvas({
  floor,
  onFloorChange,
  plan,
  onEdit,
  tokens: allTokens,
  onMoveToken,
  onNudgeToken,
  onRemoveToken,
  onChangeTokenFloor,
  ref,
}: MapCanvasProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const [view, setView] = useState<View>(INITIAL_VIEW)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [override, setOverride] = useState<Override | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  /** Drop areas are shown while a token is dragged: null when hidden, else which one it is over. */
  const [drop, setDrop] = useState<{ over: DropZone | null } | null>(null)
  const dropZoneRefs = useRef(new Map<DropZone, HTMLElement>())
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<Gesture | null>(null)

  const [editing, setEditing] = useState(false)
  const [tool, setTool] = useState<Tool>('room')
  const [selection, setSelection] = useState<PlanSelection | null>(null)
  // The ref is what the pointer handlers continue from; the state is what gets painted.
  const editGestureRef = useRef<EditGesture | null>(null)
  const [editGesture, setEditGestureState] = useState<EditGesture | null>(null)
  const setEditGesture = (next: EditGesture | null) => {
    editGestureRef.current = next
    setEditGestureState(next)
  }
  /** Where the pointer hovers, in cells: doors and stairs are previewed before the click. */
  const [hover, setHover] = useState<Point | null>(null)
  const [roomOverride, setRoomOverride] = useState<RoomOverride | null>(null)
  /** What was just created, shown until it arrives from storage (which changes `plan`). */
  const [pending, setPending] = useState<{ draft: PlanDraft; plan: Plan } | null>(null)

  const tokens = allTokens.filter((token) => token.floor === floor)

  // The override is dropped as soon as the stored position moves on from where the
  // token was grabbed (the drag was saved, or the token was moved some other way).
  const overridden = override && tokens.find((token) => token.id === override.id)
  if (
    override &&
    (overridden?.x !== override.storedWhenGrabbed.x ||
      overridden.y !== override.storedWhenGrabbed.y)
  ) {
    setOverride(null)
  }

  if (pending && pending.plan !== plan) setPending(null)
  const overriddenRoom = roomOverride && plan.rooms.find((room) => room.id === roomOverride.id)
  if (
    roomOverride &&
    !(overriddenRoom && sameRect(overriddenRoom, roomOverride.storedWhenGrabbed))
  ) {
    setRoomOverride(null)
  }

  /** The floor plan as it is shown, which for a dragged room is not as it is stored. */
  const shownRoom =
    editGesture?.type === 'moveRoom' || editGesture?.type === 'resizeRoom'
      ? editGesture
      : roomOverride
  const floorPlan = resolveFloor(
    shownRoom
      ? {
          ...plan,
          rooms: plan.rooms.map((room) =>
            room.id === shownRoom.id ? { ...room, ...shownRoom.rect } : room,
          ),
        }
      : plan,
    floor,
  )
  const editContext: EditContext = {
    floor,
    plan: floorPlan,
    selection,
    reach: GRAB_REACH / (GRID_SIZE * view.scale),
  }
  const draft = editing
    ? (draftOf(tool, editContext, editGesture, hover) ?? pending?.draft ?? null)
    : null

  /** Every room and connection on this floor, with the name it goes by. */
  const roomNumber = new Map(plan.rooms.map((room, index) => [room.id, index + 1]))
  const shown = (kind: 'doors' | 'hallways' | 'stairs', id: string) =>
    floorPlan[kind].some((item) => item.id === id)
  const items: (PlanSelection & { label: string })[] = [
    ...floorPlan.rooms.map((room) => ({
      kind: 'room' as const,
      id: room.id,
      label: t('map.plan.room', { number: roomNumber.get(room.id) }),
    })),
    ...plan.doors
      .filter((door) => shown('doors', door.id))
      .map((door) => ({
        kind: 'door' as const,
        id: door.id,
        label: t('map.plan.door', { number: roomNumber.get(door.roomId) }),
      })),
    ...plan.hallways
      .filter((hallway) => shown('hallways', hallway.id))
      .map((hallway) => ({
        kind: 'hallway' as const,
        id: hallway.id,
        label: t('map.plan.hallway', {
          from: roomNumber.get(hallway.roomId),
          to: roomNumber.get(hallway.toRoomId),
        }),
      })),
    ...plan.stairs
      .filter((stairs) => shown('stairs', stairs.id))
      .map((stairs) => ({
        kind: 'stairs' as const,
        id: stairs.id,
        label: t(stairs.direction === 'up' ? 'map.plan.stairsUp' : 'map.plan.stairsDown', {
          number: roomNumber.get(stairs.roomId),
        }),
      })),
  ]
  /** The selection, unless what was selected is gone or on another floor. */
  const selected =
    (editing && selection && items.find((item) => itemKey(item) === itemKey(selection))) || null

  /** The tokens where they are shown, which for a dragged token is not where it is stored. */
  const shownTokens = tokens.map((token) =>
    override?.id === token.id ? { ...token, ...override.position } : token,
  )

  /** Position of a pointer relative to the canvas' top-left corner. */
  const toCanvas = (client: { clientX: number; clientY: number }): Point => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: client.clientX - rect.left, y: client.clientY - rect.top }
  }

  /** The drop area a pointer is over. None while the drop areas are not shown. */
  const dropZoneAt = (client: { clientX: number; clientY: number }): DropZone | null => {
    for (const [zone, element] of dropZoneRefs.current) {
      const rect = element.getBoundingClientRect()
      if (
        client.clientX >= rect.left &&
        client.clientX <= rect.right &&
        client.clientY >= rect.top &&
        client.clientY <= rect.bottom
      ) {
        return zone
      }
    }
    return null
  }

  /** Position of a pointer on the floor plan, in cells. */
  const toCells = (client: { clientX: number; clientY: number }): Point =>
    mapToCells(screenToMap(view, toCanvas(client)))

  /** Selects with the pointer. Focus goes along, so that the keys work on what was clicked. */
  const select = (next: PlanSelection | null) => {
    setSelection(next)
    if (!next) return
    const button = canvasRef.current?.querySelector(`[data-item="${itemKey(next)}"]`)
    if (button instanceof HTMLElement) button.focus()
  }

  const stopEditing = () => {
    setEditing(false)
    setEditGesture(null)
    setSelection(null)
    setHover(null)
  }

  const canvasCenter = (): Point => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { x: rect.width / 2, y: rect.height / 2 }
  }

  useImperativeHandle(
    ref,
    () => ({
      clientToMap(client) {
        const rect = canvasRef.current!.getBoundingClientRect()
        const inside =
          client.x >= rect.left &&
          client.x <= rect.right &&
          client.y >= rect.top &&
          client.y <= rect.bottom
        return inside
          ? screenToMap(view, { x: client.x - rect.left, y: client.y - rect.top })
          : null
      },
    }),
    [view],
  )

  // Follows the size the layout gives the canvas.
  useEffect(() => {
    const canvas = canvasRef.current!
    const observer = new ResizeObserver(() => {
      const { width, height } = canvas.getBoundingClientRect()
      setSize({ width, height })
    })
    observer.observe(canvas)
    return () => observer.disconnect()
  }, [])

  // Repaints after every render: whatever changed, the frame is cheap to redo.
  useLayoutEffect(() => {
    const canvas = canvasRef.current!
    const ctx = canvas.getContext('2d')
    if (!ctx) return

    // The backing store has one pixel per device pixel, so high-density screens stay sharp.
    const density = window.devicePixelRatio || 1
    const pixelWidth = Math.round(size.width * density)
    const pixelHeight = Math.round(size.height * density)
    if (canvas.width !== pixelWidth) canvas.width = pixelWidth
    if (canvas.height !== pixelHeight) canvas.height = pixelHeight
    ctx.setTransform(density, 0, 0, density, 0, 0)

    // The colours come from CSS, so the canvas follows the light or dark scheme.
    const style = getComputedStyle(canvas)
    drawMap(ctx, {
      ...size,
      view,
      tokens: shownTokens,
      focusedId,
      plan: floorPlan,
      selection: selected,
      draft,
      colors: {
        foreground: style.color,
        background: style.backgroundColor,
        focus: style.outlineColor,
      },
    })
  })

  // React registers wheel listeners as passive, which cannot stop the page from scrolling.
  useEffect(() => {
    const canvas = canvasRef.current!
    const onWheel = (event: WheelEvent) => {
      event.preventDefault()
      const rect = canvas.getBoundingClientRect()
      const anchor = { x: event.clientX - rect.left, y: event.clientY - rect.top }
      setView((current) => zoomAt(current, anchor, Math.exp(-event.deltaY * 0.0015)))
    }
    canvas.addEventListener('wheel', onWheel, { passive: false })
    return () => canvas.removeEventListener('wheel', onWheel)
  }, [])

  /** Where a dragged token is, in map coordinates, with the pointer at a canvas position. */
  const tokenDragPosition = (drag: Gesture & { type: 'token' }, pointer: Point): Point => ({
    x: drag.origin.x + (pointer.x - drag.grabbedAt.x) / view.scale,
    y: drag.origin.y + (pointer.y - drag.grabbedAt.y) / view.scale,
  })

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const position = toCanvas(event)
    pointers.current.set(event.pointerId, position)
    try {
      // Keeps the gesture alive when the pointer leaves the canvas.
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Not every environment can capture every pointer; the gesture still works inside.
    }

    if (pointers.current.size === 2) {
      // A second finger turns whatever was going on into a pinch.
      setOverride(null)
      setDrop(null)
      setEditGesture(null)
      gesture.current = { type: 'pinch' }
      return
    }

    if (editing) {
      setPending(null)
      // The middle button pans whatever the tool.
      const begun = event.button === 1 ? null : beginGesture(tool, editContext, toCells(event))
      if (begun?.selection !== undefined) select(begun.selection)
      setEditGesture(begun?.gesture ?? null)
      gesture.current = begun?.gesture ? { type: 'edit' } : { type: 'pan' }
      return
    }

    // Looked up among the stored tokens: a drag starts from the stored position.
    const hit = tokenAt(view, shownTokens, position)
    const token = hit && tokens.find((candidate) => candidate.id === hit.id)
    gesture.current = token
      ? {
          type: 'token',
          id: token.id,
          grabbedAt: position,
          origin: { x: token.x, y: token.y },
          moved: false,
        }
      : { type: 'pan' }
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const position = toCanvas(event)
    const previous = pointers.current.get(event.pointerId)
    const current = gesture.current
    if (!previous || !current) {
      // Just hovering: show whether there is something to grab.
      if (editing) {
        setHover(toCells(event))
        event.currentTarget.style.cursor = editCursor(toCells(event))
      } else {
        event.currentTarget.style.cursor = tokenAt(view, shownTokens, position) ? 'move' : 'grab'
      }
      return
    }
    pointers.current.set(event.pointerId, position)

    if (current.type === 'edit') {
      if (editGestureRef.current)
        setEditGesture(moveGesture(editGestureRef.current, toCells(event)))
    } else if (current.type === 'pan') {
      setView((v) => panBy(v, { x: position.x - previous.x, y: position.y - previous.y }))
    } else if (current.type === 'token') {
      current.moved = true
      setDrop({ over: dropZoneAt(event) })
      setOverride({
        id: current.id,
        storedWhenGrabbed: current.origin,
        position: tokenDragPosition(current, position),
      })
    } else {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
      if (!other) return
      const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)
      const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      const from = middle(previous, other)
      const to = middle(position, other)
      const factor = distance(position, other) / (distance(previous, other) || 1)
      setView((v) => zoomAt(panBy(v, { x: to.x - from.x, y: to.y - from.y }), to, factor))
    }
  }

  /** The cursor says what a press at this position of the floor plan would do. */
  function editCursor(at: Point): string {
    if (tool !== 'select') return 'crosshair'
    const room = selected?.kind === 'room' && floorPlan.rooms.find((r) => r.id === selected.id)
    const handle = room && resizeHandleAt(room, at, editContext.reach)
    if (handle) {
      if (handle.x === 0) return 'ns-resize'
      if (handle.y === 0) return 'ew-resize'
      return handle.x === handle.y ? 'nwse-resize' : 'nesw-resize'
    }
    const item = itemAt(floorPlan, at, editContext.reach)
    return item?.kind === 'room' ? 'move' : item ? 'pointer' : 'grab'
  }

  function finishEditGesture() {
    const finished = editGestureRef.current
    setEditGesture(null)
    if (!finished) return
    const edit = endGesture(tool, editContext, finished)
    if (!edit) return

    // What was done stays on screen until storage has it, so nothing flickers.
    if (finished.type === 'moveRoom' || finished.type === 'resizeRoom') {
      setRoomOverride({ id: finished.id, rect: finished.rect, storedWhenGrabbed: finished.origin })
    } else {
      const created = draftOf(tool, editContext, finished, null)
      if (created) setPending({ draft: created, plan })
    }
    onEdit(edit)
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>, cancelled = false) {
    pointers.current.delete(event.pointerId)
    const current = gesture.current
    if (current?.type === 'edit') {
      // A gesture the browser took away (pointercancel) changes nothing.
      if (cancelled) setEditGesture(null)
      else finishEditGesture()
    }
    if (current?.type === 'token' && current.moved && override?.id === current.id) {
      const zone = dropZoneAt(event)
      if (zone === 'floorUp' || zone === 'floorDown') {
        // The token keeps its place on the map and leaves this floor.
        setOverride(null)
        onChangeTokenFloor(current.id, zone === 'floorUp' ? 1 : -1)
      } else if (zone === 'trash') {
        // Here and below, the override stays until the stored token changes, so nothing jumps back.
        onRemoveToken(current.id)
      } else if (cancelled) {
        onMoveToken(current.id, override.position)
      } else {
        // Taken from this event: the last move may not have been rendered into `override` yet.
        const position = tokenDragPosition(current, toCanvas(event))
        setOverride({ ...override, position })
        onMoveToken(current.id, position)
      }
    }
    setDrop(null)
    // Lifting one of two fingers continues as a pan with the other.
    gesture.current = pointers.current.size === 1 ? { type: 'pan' } : null
  }

  function handleTokenKeyDown(event: KeyboardEvent, token: MapToken) {
    const step = ARROW_KEYS[event.key]
    const floors = FLOOR_KEYS[event.key]
    if (!step && !floors) return
    event.preventDefault()
    // Relative, because the token's position here may lag behind fast key presses.
    if (step) onNudgeToken(token.id, step)
    else if (floors) onChangeTokenFloor(token.id, floors)
  }

  /** `focusNext`: where focus goes, rather than getting lost with the button of what is deleted. */
  function deleteItem(item: PlanSelection, focusNext: Element | null | undefined) {
    if (focusNext instanceof HTMLElement) focusNext.focus()
    setSelection(null)
    onEdit({ type: 'delete', ...item })
  }

  function handleItemKeyDown(event: KeyboardEvent, item: PlanSelection) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      const button = event.currentTarget
      deleteItem(item, button.nextElementSibling ?? button.previousElementSibling)
      return
    }
    const step = ARROW_KEYS[event.key]
    if (item.kind !== 'room' || !step) return
    event.preventDefault()
    const by = { x: step.x / GRID_SIZE, y: step.y / GRID_SIZE }
    onEdit({ type: event.shiftKey ? 'growRoom' : 'nudgeRoom', id: item.id, by })
  }

  /** The tokens that have a button: those on this floor, and one that was just sent off it. */
  const reachableTokens = allTokens.filter(
    (token) => token.floor === floor || token.id === focusedId,
  )

  return (
    <div
      className="map-canvas"
      onKeyDown={(event) => {
        if (event.key !== 'Escape' || !editing) return
        // Abandons what is being drawn, or else lets go of the selection.
        if (editGestureRef.current) {
          setEditGesture(null)
          gesture.current = null
        } else setSelection(null)
      }}
    >
      <canvas
        ref={canvasRef}
        role="application"
        aria-label={t('map.canvas')}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={(event) => handlePointerUp(event, true)}
        onPointerLeave={() => setHover(null)}
        // Keeps a press on the canvas from taking focus away from what it selects.
        onMouseDown={(event) => editing && event.preventDefault()}
      >
        {reachableTokens.map((token) => (
          <button
            key={token.id}
            type="button"
            aria-label={token.name}
            aria-description={t('map.tokenHint')}
            onFocus={() => setFocusedId(token.id)}
            onBlur={() => setFocusedId(null)}
            onKeyDown={(event) => handleTokenKeyDown(event, token)}
          />
        ))}
        {editing &&
          items.map((item) => (
            <button
              key={itemKey(item)}
              data-item={itemKey(item)}
              type="button"
              aria-label={item.label}
              aria-description={t(item.kind === 'room' ? 'map.plan.roomHint' : 'map.plan.itemHint')}
              onFocus={() => setSelection({ kind: item.kind, id: item.id })}
              onKeyDown={(event) => handleItemKeyDown(event, item)}
            />
          ))}
      </canvas>

      <div className="map-edit">
        <button
          type="button"
          aria-pressed={editing}
          onClick={() => (editing ? stopEditing() : setEditing(true))}
        >
          {t('map.edit.toggle')}
        </button>
        {editing && (
          <>
            <div role="toolbar" aria-label={t('map.edit.tools')}>
              {TOOLS.map((name) => (
                <button
                  key={name}
                  type="button"
                  aria-pressed={tool === name}
                  onClick={() => {
                    setTool(name)
                    setEditGesture(null)
                  }}
                >
                  {t(`map.edit.tool.${name}`)}
                </button>
              ))}
              {selected && (
                <button
                  type="button"
                  className="map-edit-delete"
                  onClick={(event) =>
                    deleteItem(selected, event.currentTarget.parentElement?.querySelector('button'))
                  }
                >
                  {t('common.delete', { name: selected.label })}
                </button>
              )}
            </div>
            <p role="status">{t(`map.edit.hint.${tool}`)}</p>
          </>
        )}
      </div>

      {drop && (
        <div className="map-drop-zones">
          {DROP_ZONES.map((zone) => (
            <div
              key={zone}
              ref={(element) => {
                if (element) dropZoneRefs.current.set(zone, element)
                else dropZoneRefs.current.delete(zone)
              }}
              className="map-drop-zone"
              data-zone={zone}
              data-over={drop.over === zone ? '' : undefined}
            >
              {t(`map.drop.${zone}`)}
            </div>
          ))}
        </div>
      )}

      <div className="map-floor" role="group" aria-label={t('map.floor.label')}>
        <button
          type="button"
          aria-label={t('map.floor.down')}
          onClick={() => onFloorChange(floor - 1)}
        >
          ↓
        </button>
        <output aria-live="polite">{t('map.floor.name', { number: floor })}</output>
        <button
          type="button"
          aria-label={t('map.floor.up')}
          onClick={() => onFloorChange(floor + 1)}
        >
          ↑
        </button>
      </div>

      <div className="map-zoom" role="group" aria-label={t('map.zoom')}>
        <button
          type="button"
          aria-label={t('map.zoomOut')}
          onClick={() => setView((v) => zoomAt(v, canvasCenter(), 1 / BUTTON_ZOOM_FACTOR))}
        >
          −
        </button>
        <button type="button" aria-label={t('map.resetView')} onClick={() => setView(INITIAL_VIEW)}>
          {Math.round(view.scale * 100)}%
        </button>
        <button
          type="button"
          aria-label={t('map.zoomIn')}
          onClick={() => setView((v) => zoomAt(v, canvasCenter(), BUTTON_ZOOM_FACTOR))}
        >
          +
        </button>
      </div>
    </div>
  )
}
