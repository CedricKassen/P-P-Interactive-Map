import {
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useRef,
  useState,
  type KeyboardEvent,
  type PointerEvent,
  type ReactNode,
  type Ref,
} from 'react'
import { useTranslation } from 'react-i18next'
import type { CellRect, PlanEdit } from '../../db/plan'
import { GRID_SIZE, type Point } from '../../db/placements'
import { confineTo } from './confine'
import { drawMap, tokenAt, type MapToken } from './drawMap'
import {
  beginGesture,
  draftOf,
  endGesture,
  moveGesture,
  type EditContext,
  type EditGesture,
  type PlanDraft,
  type Tool,
} from './editTools'
import {
  boundsOf,
  itemAt,
  mapToCells,
  resizeHandleAt,
  resolveFloor,
  sameRect,
  stairsAt,
  type Plan,
  type PlanSelection,
} from './plan'
import { itemKey, labelItems } from './planLabels'
import {
  centerOn,
  fitView,
  panBy,
  screenToMap,
  zoomAt,
  type Bounds,
  type Insets,
  type View,
} from './view'

type Size = { width: number; height: number }

/** Whether a view chosen on a canvas of one size still shows about the same on another. */
function similarSize(a: Size, b: Size) {
  const close = (one: number, other: number) => Math.abs(one - other) <= 0.2 * Math.max(one, other)
  return close(a.width, b.width) && close(a.height, b.height)
}

export type MapCanvasHandle = {
  /**
   * Converts a position in the window (`clientX`/`clientY`) to map coordinates.
   * @returns null if that position is not over the canvas.
   */
  clientToMap(client: Point): Point | null
  /** The map position in the middle of what is shown. */
  center(): Point
  zoomBy(factor: number): void
  /** Shows the whole floor, and keeps doing so until the view is changed by hand. */
  fit(): void
  /** Brings a map position to the middle without changing the zoom. */
  centerOn(point: Point): void
  /** Abandons what is being drawn or dragged. @returns whether there was anything. */
  cancelGesture(): boolean
}

/** The map is being used at the table, or its floor plan is being drawn. */
export type MapMode = 'run' | 'edit'

type MapCanvasProps = {
  mode: MapMode
  /** What the pointer does to the floor plan. Only matters in edit mode. */
  tool: Tool
  /** The floor of the map that is shown. */
  floor: number
  onFloorChange: (floor: number) => void
  /** The rooms, doors, hallways and stairs of all floors. */
  plan: Plan
  /** The floor plan was changed in edit mode. */
  onEdit: (edit: PlanEdit) => void
  selection: PlanSelection | null
  onSelectionChange: (selection: PlanSelection | null) => void
  /** The tokens on all floors. */
  tokens: MapToken[]
  selectedTokenId: string | null
  onSelectToken: (id: string | null) => void
  /** Someone waits to be put on the map: the next tap on it says where. */
  placing: boolean
  onPlaceAt: (at: Point) => void
  /** A token was dragged to a new position. */
  onMoveToken: (id: string, to: Point) => void
  /** A token was moved by a step with the keyboard. */
  onNudgeToken: (id: string, by: Point) => void
  onRemoveToken: (id: string) => void
  /** A token was sent `by` floors up (or, if negative, down). */
  onChangeTokenFloor: (id: string, by: number) => void
  /**
   * The view to start with, and the size of the canvas it was chosen on: on a
   * canvas of quite another size (another window, the device turned) it would
   * show some arbitrary part of the map, so the floor is fitted instead, as it
   * is without a view to start with.
   */
  initialView?: { view: View; size: Size } | null
  /** `view` is null while the floor is being fitted; `scale` is what is shown either way. */
  onViewChange?: (view: View | null, scale: number, size: Size) => void
  /** Controls that lie over the map. */
  children?: ReactNode
  ref?: Ref<MapCanvasHandle>
}

const ARROW_KEYS: Record<string, Point> = {
  ArrowLeft: { x: -GRID_SIZE, y: 0 },
  ArrowRight: { x: GRID_SIZE, y: 0 },
  ArrowUp: { x: 0, y: -GRID_SIZE },
  ArrowDown: { x: 0, y: GRID_SIZE },
}

const FLOOR_KEYS: Record<string, number> = { PageUp: 1, PageDown: -1 }
/** How close, in screen pixels, the pointer has to be to a wall or door to grab it. */
const GRAB_REACH = 8
/** A press that moves less than this many pixels is a tap, not a drag. */
const TAP_SLOP = 6
/** What fitting keeps clear at the edges of the canvas: the controls that lie over it. */
const FIT_INSETS: Insets = { top: 72, right: 32, bottom: 96, left: 32 }
/** Room around a token when a floor is fitted, in map units: its name hangs below it. */
const TOKEN_MARGIN = GRID_SIZE

/** What the pointers on the canvas are currently doing. */
type Gesture =
  | { type: 'pan'; start: Point; moved: boolean }
  | { type: 'pinch' }
  | { type: 'token'; id: string; player: boolean; grabbedAt: Point; origin: Point; moved: boolean }
  /** A tool of the edit mode is at work; see `editGesture`. */
  | { type: 'edit' }

/** A token position that is shown instead of the stored one, during and just after a drag. */
type Override = { id: string; position: Point; storedWhenGrabbed: Point }

/** The same for a room that was moved or resized. */
type RoomOverride = { id: string; rect: CellRect; storedWhenGrabbed: CellRect }

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y)

/**
 * An endless, zoomable map drawn on a `<canvas>`: a grid with tokens on it.
 * Zooming scales the grid and the distances between tokens, not the tokens.
 *
 * - Drag the background to pan; wheel or pinch to zoom.
 * - Drag a token to move it freely (tokens do not snap to the grid; players
 *   stay inside the rooms unless the floor has a way out, see `confine.ts`). Tap it to
 *   select it: what can be done with a selected token is up to whoever uses
 *   this component, which is told about the selection.
 * - While someone is being placed, a tap anywhere says where.
 * - A map has floors, of which one is shown. Rooms, doors, hallways and stairs
 *   are painted under the tokens. Tapping stairs while running a session
 *   follows them to the other floor.
 * - In edit mode the pointer works on the floor plan with the current tool;
 *   the gestures are in `editTools.ts`. Rooms and what connects them snap to
 *   the grid. The select tool also moves tokens. Dragging pans only where the
 *   tool has nothing to do, and always with the middle button or two fingers.
 *
 * What is painted is invisible to assistive technology and the keyboard, so
 * every token also exists as a button inside the canvas element, and in edit
 * mode so does every room, door, hallway and stairs. Those buttons are never
 * displayed; they carry focus, the name and the keys.
 */
export function MapCanvas({
  mode,
  tool,
  floor,
  onFloorChange,
  plan,
  onEdit,
  selection,
  onSelectionChange,
  tokens: allTokens,
  selectedTokenId,
  onSelectToken,
  placing,
  onPlaceAt,
  onMoveToken,
  onNudgeToken,
  onRemoveToken,
  onChangeTokenFloor,
  initialView = null,
  onViewChange,
  children,
  ref,
}: MapCanvasProps) {
  const { t } = useTranslation()
  const canvasRef = useRef<HTMLCanvasElement>(null)
  /** Null until the view is changed by hand: the floor is then fitted to the canvas. */
  const [chosenView, setChosenView] = useState<View | null>(initialView?.view ?? null)
  const [size, setSize] = useState({ width: 0, height: 0 })
  const [override, setOverride] = useState<Override | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<Gesture | null>(null)

  const editing = mode === 'edit'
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

  /** Everything on this floor, in map coordinates: what "fit" shows. */
  const floorBounds = (): Bounds | null => {
    const cells = boundsOf(floorPlan)
    const boxes: Bounds[] = [
      ...(cells
        ? [
            {
              x: cells.x * GRID_SIZE,
              y: cells.y * GRID_SIZE,
              width: cells.width * GRID_SIZE,
              height: cells.height * GRID_SIZE,
            },
          ]
        : []),
      ...tokens.map((token) => ({
        x: token.x - TOKEN_MARGIN,
        y: token.y - TOKEN_MARGIN,
        width: TOKEN_MARGIN * 2,
        height: TOKEN_MARGIN * 2,
      })),
    ]
    if (boxes.length === 0) return null
    const left = Math.min(...boxes.map((box) => box.x))
    const top = Math.min(...boxes.map((box) => box.y))
    const right = Math.max(...boxes.map((box) => box.x + box.width))
    const bottom = Math.max(...boxes.map((box) => box.y + box.height))
    return { x: left, y: top, width: right - left, height: bottom - top }
  }
  const view = chosenView ?? fitView(floorBounds(), size, FIT_INSETS)
  /** Changes the view by hand, starting from what is shown. From then on it is not fitted. */
  const setView = (change: (view: View) => View) =>
    setChosenView((current) => change(current ?? view))
  /** Before anything is changed on the map: it must not shift under the pointer by refitting. */
  const freezeView = () => setView((current) => current)

  const editContext: EditContext = {
    floor,
    plan: floorPlan,
    selection,
    reach: GRAB_REACH / (GRID_SIZE * view.scale),
  }
  const draft =
    editing && !placing
      ? (draftOf(tool, editContext, editGesture, hover) ?? pending?.draft ?? null)
      : null

  const items = labelItems(plan, floorPlan, t)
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

  /** Position of a pointer on the floor plan, in cells. */
  const toCells = (client: { clientX: number; clientY: number }): Point =>
    mapToCells(screenToMap(view, toCanvas(client)))

  const focusButton = (selector: string) => {
    const button = canvasRef.current?.querySelector(selector)
    if (button instanceof HTMLElement) button.focus({ preventScroll: true })
  }

  /** Selects with the pointer. Focus goes along, so that the keys work on what was clicked. */
  const select = (next: PlanSelection | null) => {
    onSelectionChange(next)
    if (next) focusButton(`[data-item="${itemKey(next)}"]`)
  }

  const canvasSize = () => {
    const rect = canvasRef.current!.getBoundingClientRect()
    return { width: rect.width, height: rect.height }
  }

  useImperativeHandle(ref, () => ({
    clientToMap(client) {
      const rect = canvasRef.current!.getBoundingClientRect()
      const inside =
        client.x >= rect.left &&
        client.x <= rect.right &&
        client.y >= rect.top &&
        client.y <= rect.bottom
      return inside ? screenToMap(view, { x: client.x - rect.left, y: client.y - rect.top }) : null
    },
    center() {
      const { width, height } = canvasSize()
      return screenToMap(view, { x: width / 2, y: height / 2 })
    },
    zoomBy(factor) {
      const { width, height } = canvasSize()
      setView((current) => zoomAt(current, { x: width / 2, y: height / 2 }, factor))
    },
    fit: () => setChosenView(null),
    centerOn(point) {
      const bounds = canvasSize()
      setView((current) => centerOn(current, point, bounds))
    },
    cancelGesture() {
      if (!editGestureRef.current) return false
      setEditGesture(null)
      gesture.current = null
      return true
    },
  }))

  // Follows the size the layout gives the canvas.
  useEffect(() => {
    const canvas = canvasRef.current!
    let measured = false
    const observer = new ResizeObserver(() => {
      const { width, height } = canvas.getBoundingClientRect()
      setSize({ width, height })
      if (measured || width === 0 || height === 0) return
      measured = true
      const chosenOn = initialView?.size
      if (chosenOn && !similarSize(chosenOn, { width, height })) setChosenView(null)
    })
    observer.observe(canvas)
    return () => observer.disconnect()
    // The view to start with matters once, when the canvas is first measured.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  useEffect(() => {
    onViewChange?.(chosenView, view.scale, size)
    // Reported when the view changes, not when the callback does.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chosenView, view.scale, size.width, size.height])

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
      selectedTokenId,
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
  // Subscribed anew on every render, because the handler starts from the view that is shown.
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
  })

  /** Where a dragged token is, in map coordinates, with the pointer at a canvas position. */
  const tokenDragPosition = (drag: Gesture & { type: 'token' }, pointer: Point): Point => {
    const position = {
      x: drag.origin.x + (pointer.x - drag.grabbedAt.x) / view.scale,
      y: drag.origin.y + (pointer.y - drag.grabbedAt.y) / view.scale,
    }
    // A player stops at the walls of a floor that cannot be left.
    return drag.player ? confineTo(floorPlan, position) : position
  }

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    const position = toCanvas(event)
    pointers.current.set(event.pointerId, position)
    freezeView()
    try {
      // Keeps the gesture alive when the pointer leaves the canvas.
      event.currentTarget.setPointerCapture(event.pointerId)
    } catch {
      // Not every environment can capture every pointer; the gesture still works inside.
    }

    if (pointers.current.size === 2) {
      // A second finger turns whatever was going on into a pinch.
      setOverride(null)
      setEditGesture(null)
      gesture.current = { type: 'pinch' }
      return
    }

    const pan: Gesture = { type: 'pan', start: position, moved: false }
    // While someone is being placed, a tap means "here", whatever is under it.
    if (placing || event.button === 1) {
      gesture.current = pan
      return
    }

    // Tokens lie on top. Looked up among the stored tokens: a drag starts from the stored position.
    const hit = !editing || tool === 'select' ? tokenAt(view, shownTokens, position) : undefined
    const token = hit && tokens.find((candidate) => candidate.id === hit.id)
    if (token) {
      if (editing) onSelectionChange(null)
      gesture.current = {
        type: 'token',
        id: token.id,
        player: token.kind === 'player',
        grabbedAt: position,
        origin: { x: token.x, y: token.y },
        moved: false,
      }
      return
    }

    if (editing) {
      setPending(null)
      onSelectToken(null)
      const begun = beginGesture(tool, editContext, toCells(event))
      if (begun.selection !== undefined) select(begun.selection)
      setEditGesture(begun.gesture)
      gesture.current = begun.gesture ? { type: 'edit' } : pan
      return
    }
    gesture.current = pan
  }

  function handlePointerMove(event: PointerEvent<HTMLCanvasElement>) {
    const position = toCanvas(event)
    const previous = pointers.current.get(event.pointerId)
    const current = gesture.current
    if (!previous || !current) {
      // Just hovering: show whether there is something to grab.
      const cells = toCells(event)
      if (editing && !placing) setHover(cells)
      event.currentTarget.style.cursor = hoverCursor(position, cells)
      return
    }
    pointers.current.set(event.pointerId, position)

    if (current.type === 'edit') {
      if (editGestureRef.current)
        setEditGesture(moveGesture(editGestureRef.current, toCells(event)))
    } else if (current.type === 'pan') {
      if (distance(position, current.start) > TAP_SLOP) current.moved = true
      setView((v) => panBy(v, { x: position.x - previous.x, y: position.y - previous.y }))
    } else if (current.type === 'token') {
      // A finger never holds quite still: a tap on a token must not move it.
      if (!current.moved && distance(position, current.grabbedAt) <= TAP_SLOP) return
      current.moved = true
      setOverride({
        id: current.id,
        storedWhenGrabbed: current.origin,
        position: tokenDragPosition(current, position),
      })
    } else {
      const other = [...pointers.current].find(([id]) => id !== event.pointerId)?.[1]
      if (!other) return
      const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 })
      const from = middle(previous, other)
      const to = middle(position, other)
      const factor = distance(position, other) / (distance(previous, other) || 1)
      setView((v) => zoomAt(panBy(v, { x: to.x - from.x, y: to.y - from.y }), to, factor))
    }
  }

  /** The cursor says what a press at this position would do. */
  function hoverCursor(position: Point, cells: Point): string {
    if (placing) return 'copy'
    if (!editing || tool === 'select') {
      if (tokenAt(view, shownTokens, position)) return 'move'
    }
    if (!editing) return stairsAt(floorPlan.stairs, cells) ? 'pointer' : 'grab'
    if (tool !== 'select') return 'crosshair'
    const room = selected?.kind === 'room' && floorPlan.rooms.find((r) => r.id === selected.id)
    const handle = room && resizeHandleAt(room, cells, editContext.reach)
    if (handle) {
      if (handle.x === 0) return 'ns-resize'
      if (handle.y === 0) return 'ew-resize'
      return handle.x === handle.y ? 'nwse-resize' : 'nesw-resize'
    }
    const item = itemAt(floorPlan, cells, editContext.reach)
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

  /** A press on the background that went nowhere. */
  function handleTap(position: Point) {
    if (placing) {
      onPlaceAt(screenToMap(view, position))
      return
    }
    onSelectToken(null)
    if (editing) return
    // At the table, stairs are a way to the floor they lead to.
    const stairs = stairsAt(floorPlan.stairs, mapToCells(screenToMap(view, position)))
    if (stairs) onFloorChange(floor + (stairs.up ? 1 : -1))
  }

  function handlePointerUp(event: PointerEvent<HTMLCanvasElement>, cancelled = false) {
    pointers.current.delete(event.pointerId)
    const current = gesture.current
    if (current?.type === 'edit') {
      // A gesture the browser took away (pointercancel) changes nothing.
      if (cancelled) setEditGesture(null)
      else finishEditGesture()
    }
    if (current?.type === 'pan' && !current.moved && !cancelled) handleTap(toCanvas(event))
    if (current?.type === 'token') {
      if (!current.moved) {
        if (!cancelled) {
          const picked = selectedTokenId === current.id ? null : current.id
          onSelectToken(picked)
          // Focus goes along, so that the keys work on the token that was tapped.
          if (picked) focusButton(`[data-token="${picked}"]`)
        }
      } else if (override?.id === current.id) {
        // The override stays until the stored token changes, so nothing jumps back.
        if (cancelled) {
          onMoveToken(current.id, override.position)
        } else {
          // Taken from this event: the last move may not have been rendered into `override` yet.
          const position = tokenDragPosition(current, toCanvas(event))
          setOverride({ ...override, position })
          onMoveToken(current.id, position)
        }
      }
    }
    // Lifting one of two fingers continues as a pan with the other. It is not a tap any more.
    const remaining = [...pointers.current.values()][0]
    gesture.current =
      pointers.current.size === 1 && remaining
        ? { type: 'pan', start: remaining, moved: true }
        : null
  }

  function handleTokenKeyDown(event: KeyboardEvent, token: MapToken) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      const button = event.currentTarget
      // Focus moves on, rather than getting lost with the button of what is removed.
      const next = button.nextElementSibling ?? button.previousElementSibling
      if (next instanceof HTMLElement) next.focus()
      onRemoveToken(token.id)
      return
    }
    const step = ARROW_KEYS[event.key]
    const floors = FLOOR_KEYS[event.key]
    if (!step && !floors) return
    event.preventDefault()
    freezeView()
    // Relative, because the token's position here may lag behind fast key presses.
    if (step) onNudgeToken(token.id, step)
    else if (floors) onChangeTokenFloor(token.id, floors)
  }

  function handleItemKeyDown(event: KeyboardEvent, item: PlanSelection) {
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      const button = event.currentTarget
      const next = button.nextElementSibling ?? button.previousElementSibling
      if (next instanceof HTMLElement) next.focus()
      else onSelectionChange(null)
      onEdit({ type: 'delete', ...item })
      return
    }
    const step = ARROW_KEYS[event.key]
    if (item.kind !== 'room' || !step) return
    event.preventDefault()
    freezeView()
    const by = { x: step.x / GRID_SIZE, y: step.y / GRID_SIZE }
    onEdit({ type: event.shiftKey ? 'growRoom' : 'nudgeRoom', id: item.id, by })
  }

  /** The tokens that have a button: those on this floor, and one that was just sent off it. */
  const reachableTokens = allTokens.filter(
    (token) => token.floor === floor || token.id === focusedId,
  )

  return (
    <div className="map-surface">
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
        onMouseDown={(event) => event.preventDefault()}
      >
        {reachableTokens.map((token) => (
          <button
            key={token.id}
            data-token={token.id}
            type="button"
            aria-label={token.name}
            aria-description={t('map.tokenHint')}
            aria-pressed={token.id === selectedTokenId}
            onFocus={() => {
              setFocusedId(token.id)
              onSelectToken(token.id)
            }}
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
              onFocus={() => onSelectionChange({ kind: item.kind, id: item.id })}
              onKeyDown={(event) => handleItemKeyDown(event, item)}
            />
          ))}
      </canvas>
      {children}
    </div>
  )
}
