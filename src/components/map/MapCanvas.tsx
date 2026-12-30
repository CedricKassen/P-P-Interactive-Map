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
import { flushSync } from 'react-dom'
import { useTranslation } from 'react-i18next'
import type { CellRect, PlanEdit } from '../../db/plan'
import { GRID_SIZE, type Point } from '../../db/placements'
import { confineTo } from './confine'
import { drawMap, tokenAt, type MapToken } from './drawMap'
import { NOTE_MIN_SIZE } from '../../db/notes'
import { noteAt, onNoteCheck, onNoteHandle, type MapNote, type NoteSize } from './drawNotes'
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
  showBounds,
  visibleBounds,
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
  /** The part of the map that is shown, in map coordinates. */
  visible(): Bounds
  /** Shows this part of the map, as large as it goes. */
  show(bounds: Bounds): void
  /** Abandons what is being drawn or dragged. @returns whether there was anything. */
  cancelGesture(): boolean
}

/** The map is being used at the table, or its floor plan is being drawn. */
export type MapMode = 'run' | 'edit'

type MapCanvasProps = {
  mode: MapMode
  /** What the pointer does to the floor plan. Only matters in edit mode. */
  tool: Tool
  /**
   * Something on the map was tapped with a tool that had nothing to do there:
   * it is selected, which is the business of the select tool.
   */
  onToolChange: (tool: Tool) => void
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
   * The notes to show, on all floors. A tap selects one, and one on its box
   * ticks it off, in both modes; moving, resizing,
   * adding and deleting them is for edit mode.
   */
  notes: MapNote[]
  selectedNoteId: string | null
  onSelectNote: (id: string | null) => void
  /** The note tool was used at a map position. */
  onAddNote: (at: Point) => void
  onMoveNote: (id: string, to: Point) => void
  onNudgeNote: (id: string, by: Point) => void
  onDeleteNote: (id: string) => void
  /** The box on a note was tapped: it is ticked off, or open again. */
  onToggleNoteDone: (id: string) => void
  /** A note was dragged to a new size by its corner. */
  onResizeNote: (id: string, size: NoteSize) => void
  /** A note was made larger (or, with negative numbers, smaller) with the keyboard. */
  onGrowNote: (id: string, by: Point) => void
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
  /** A token or a note is being dragged. `player`: it is a token that walls hold back. */
  | {
      type: 'move'
      what: 'token' | 'note'
      id: string
      player: boolean
      grabbedAt: Point
      origin: Point
      moved: boolean
    }
  /** The selected note is being resized by its corner. */
  | { type: 'resizeNote'; id: string; grabbedAt: Point; origin: NoteSize; moved: boolean }
  /** A tool of the edit mode is at work; see `editGesture`. `start` tells a tap from a drag. */
  | { type: 'edit'; start: Point }

/** A position of a token or note that is shown instead of the stored one, during and just after a drag. */
type Override = { id: string; position: Point; storedWhenGrabbed: Point }

/** The same for the size of a note. */
type SizeOverride = { id: string; size: NoteSize; storedWhenGrabbed: NoteSize }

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
 * - Notes lie between the floor plan and the tokens. In edit mode the select
 *   and the note tool pick them up like tokens, and the note tool sticks a new
 *   one wherever the map is tapped; the selected note is resized by its
 *   bottom right corner. While running a session a note can only
 *   be tapped, which selects it.
 * - A map has floors, of which one is shown. Rooms, doors, hallways and stairs
 *   are painted under the tokens. Tapping stairs while running a session
 *   follows them to the other floor.
 * - In edit mode the pointer works on the floor plan with the current tool;
 *   the gestures are in `editTools.ts`. Rooms and what connects them snap to
 *   the grid. The select and the actor tool also move tokens. A tap on something that the
 *   current tool has no use for selects it and switches to the select tool. Dragging pans only where the
 *   tool has nothing to do, and always with the middle button or two fingers.
 *
 * What is painted is invisible to assistive technology and the keyboard, so
 * every token and note also exists as a button inside the canvas element, and
 * in edit mode so does every room, door, hallway and stairs. Those buttons are never
 * displayed; they carry focus, the name and the keys.
 */
export function MapCanvas({
  mode,
  tool,
  onToolChange,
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
  notes: allNotes,
  selectedNoteId,
  onSelectNote,
  onAddNote,
  onMoveNote,
  onNudgeNote,
  onDeleteNote,
  onToggleNoteDone,
  onResizeNote,
  onGrowNote,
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
  const [sizeOverride, setSizeOverride] = useState<SizeOverride | null>(null)
  const [focusedId, setFocusedId] = useState<string | null>(null)
  const pointers = useRef(new Map<number, Point>())
  const gesture = useRef<Gesture | null>(null)
  /** `show` was called: the view is not this device's own choice any more. */
  const directed = useRef(false)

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
  const notes = allNotes.filter((note) => note.floor === floor)
  /** Notes answer to the pointer with the tools that are not busy with the floor plan. */
  const notesInReach = editing && (tool === 'select' || tool === 'note')
  /** Tokens are picked up at the table, and in edit mode with the select and the actor tool. */
  const tokensInReach = !editing || tool === 'select' || tool === 'actor'

  // The override is dropped as soon as the stored position moves on from where the
  // token or note was grabbed (the drag was saved, or it was moved some other way).
  const overridden =
    override && [...tokens, ...notes].find((candidate) => candidate.id === override.id)
  if (
    override &&
    (overridden?.x !== override.storedWhenGrabbed.x ||
      overridden.y !== override.storedWhenGrabbed.y)
  ) {
    setOverride(null)
  }
  const resized = sizeOverride && notes.find((note) => note.id === sizeOverride.id)
  if (
    sizeOverride &&
    (resized?.width !== sizeOverride.storedWhenGrabbed.width ||
      resized.height !== sizeOverride.storedWhenGrabbed.height)
  ) {
    setSizeOverride(null)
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
  const shownNotes = notes.map((note) => ({
    ...note,
    ...(override?.id === note.id ? override.position : null),
    ...(sizeOverride?.id === note.id ? sizeOverride.size : null),
  }))
  /** The selected note, if its corner can be grabbed to resize it. */
  const resizable = notesInReach ? shownNotes.find((note) => note.id === selectedNoteId) : undefined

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
    visible: () => visibleBounds(view, canvasSize()),
    show(bounds) {
      const size = canvasSize()
      if (size.width === 0 || size.height === 0) return
      directed.current = true
      setChosenView(showBounds(bounds, size))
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
      // Repainted before the browser shows the new layout: left to a later render,
      // the old picture would be shown for a frame, stretched to the new size.
      flushSync(() => {
        setSize({ width, height })
        if (measured || width === 0 || height === 0) return
        measured = true
        const chosenOn = initialView?.size
        if (chosenOn && !directed.current && !similarSize(chosenOn, { width, height }))
          setChosenView(null)
      })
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
      notes: shownNotes,
      focusedId,
      selectedTokenId,
      selectedNoteId,
      resizableNotes: editing,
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

  /** Where a dragged token or note is, in map coordinates, with the pointer at a canvas position. */
  const dragPosition = (drag: Gesture & { type: 'move' }, pointer: Point): Point => {
    const position = {
      x: drag.origin.x + (pointer.x - drag.grabbedAt.x) / view.scale,
      y: drag.origin.y + (pointer.y - drag.grabbedAt.y) / view.scale,
    }
    // A player stops at the walls of a floor that cannot be left.
    return drag.player ? confineTo(floorPlan, position) : position
  }

  /** The size of a note that is being resized, with the pointer at a canvas position. */
  const dragSize = (drag: Gesture & { type: 'resizeNote' }, pointer: Point): NoteSize => ({
    width: Math.max(NOTE_MIN_SIZE, drag.origin.width + (pointer.x - drag.grabbedAt.x) / view.scale),
    height: Math.max(
      NOTE_MIN_SIZE,
      drag.origin.height + (pointer.y - drag.grabbedAt.y) / view.scale,
    ),
  })

  function handlePointerDown(event: PointerEvent<HTMLCanvasElement>) {
    // The canvas does not take the focus on a press (see `onMouseDown`), so a field that is
    // being typed in would never be left, and what it holds would be lost when the press
    // selects something else. Leaving it here, before anything is selected, keeps the text.
    const active = document.activeElement
    if (active instanceof HTMLInputElement || active instanceof HTMLTextAreaElement) active.blur()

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
      setSizeOverride(null)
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
    const hit = tokensInReach ? tokenAt(view, shownTokens, position) : undefined
    const token = hit && tokens.find((candidate) => candidate.id === hit.id)
    if (token) {
      if (editing) onSelectionChange(null)
      gesture.current = {
        type: 'move',
        what: 'token',
        id: token.id,
        player: token.kind === 'player',
        grabbedAt: position,
        origin: { x: token.x, y: token.y },
        moved: false,
      }
      return
    }

    // The corner of the selected note is grabbed before anything else near it.
    const stored = resizable && notes.find((candidate) => candidate.id === resizable.id)
    if (stored && onNoteHandle(view, resizable, position, GRAB_REACH)) {
      gesture.current = {
        type: 'resizeNote',
        id: stored.id,
        grabbedAt: position,
        origin: { width: stored.width, height: stored.height },
        moved: false,
      }
      return
    }

    const noteHit = notesInReach ? noteAt(view, shownNotes, position) : undefined
    const note = noteHit && notes.find((candidate) => candidate.id === noteHit.id)
    if (note) {
      onSelectionChange(null)
      gesture.current = {
        type: 'move',
        what: 'note',
        id: note.id,
        player: false,
        grabbedAt: position,
        origin: { x: note.x, y: note.y },
        moved: false,
      }
      return
    }

    if (editing) {
      setPending(null)
      onSelectToken(null)
      if (tool === 'note' || tool === 'actor') {
        // A tap sticks a note (see `handleTap`), or with the actor tool does nothing;
        // a drag pans, as it does where a tool has nothing to do.
        onSelectionChange(null)
        if (tool === 'actor') onSelectNote(null)
        gesture.current = pan
        return
      }
      onSelectNote(null)
      const begun = beginGesture(tool, editContext, toCells(event))
      if (begun.selection !== undefined) select(begun.selection)
      setEditGesture(begun.gesture)
      gesture.current = begun.gesture ? { type: 'edit', start: position } : pan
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
    } else if (current.type === 'resizeNote') {
      if (!current.moved && distance(position, current.grabbedAt) <= TAP_SLOP) return
      current.moved = true
      setSizeOverride({
        id: current.id,
        storedWhenGrabbed: current.origin,
        size: dragSize(current, position),
      })
    } else if (current.type === 'move') {
      // A finger never holds quite still: a tap on a token must not move it.
      if (!current.moved && distance(position, current.grabbedAt) <= TAP_SLOP) return
      current.moved = true
      setOverride({
        id: current.id,
        storedWhenGrabbed: current.origin,
        position: dragPosition(current, position),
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
    if (tokensInReach && tokenAt(view, shownTokens, position)) return 'move'
    if (resizable && onNoteHandle(view, resizable, position, GRAB_REACH)) return 'nwse-resize'
    const note = notesInReach || !editing ? noteAt(view, shownNotes, position) : undefined
    if (note && onNoteCheck(view, note, position)) return 'pointer'
    if (note && editing) return 'move'
    if (!editing) return note || stairsAt(floorPlan.stairs, cells) ? 'pointer' : 'grab'
    if (tool === 'actor') return 'grab'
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

  /**
   * A tap in edit mode that the tool made nothing of: whatever lies there is
   * selected, and the select tool takes over, so that it can be worked on.
   * @returns whether there was anything.
   */
  function pickAt(position: Point): boolean {
    const token = tokenAt(view, shownTokens, position)
    const note = token ? undefined : noteAt(view, shownNotes, position)
    const item =
      token || note
        ? undefined
        : itemAt(floorPlan, mapToCells(screenToMap(view, position)), editContext.reach)
    if (!token && !note && !item) return false
    onToolChange('select')
    if (token) {
      onSelectToken(token.id)
      focusButton(`[data-token="${token.id}"]`)
    } else if (note) {
      onSelectNote(note.id)
      focusButton(`[data-note="${note.id}"]`)
    } else if (item) select(item)
    return true
  }

  /** @returns whether the gesture changed the floor plan. */
  function finishEditGesture(): boolean {
    const finished = editGestureRef.current
    setEditGesture(null)
    if (!finished) return false
    const edit = endGesture(tool, editContext, finished)
    if (!edit) return false

    // What was done stays on screen until storage has it, so nothing flickers.
    if (finished.type === 'moveRoom' || finished.type === 'resizeRoom') {
      setRoomOverride({ id: finished.id, rect: finished.rect, storedWhenGrabbed: finished.origin })
    } else {
      const created = draftOf(tool, editContext, finished, null)
      if (created) setPending({ draft: created, plan })
    }
    onEdit(edit)
    return true
  }

  /** A press on the background that went nowhere. */
  function handleTap(position: Point) {
    if (placing) {
      onPlaceAt(screenToMap(view, position))
      return
    }
    onSelectToken(null)
    if (editing) {
      if (tool === 'note') onAddNote(screenToMap(view, position))
      else if (tool !== 'select') pickAt(position)
      return
    }
    // While running a session a note is picked with a tap, and let go of with another;
    // a tap on its box ticks it off.
    const note = noteAt(view, shownNotes, position)
    if (note && onNoteCheck(view, note, position)) {
      onToggleNoteDone(note.id)
      return
    }
    onSelectNote(note && note.id !== selectedNoteId ? note.id : null)
    if (note) return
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
      else {
        const position = toCanvas(event)
        const changed = finishEditGesture()
        // A tap with a drawing tool that drew nothing was meant for what lies there.
        if (!changed && tool !== 'select' && distance(position, current.start) <= TAP_SLOP)
          pickAt(position)
      }
    }
    if (current?.type === 'pan' && !current.moved && !cancelled) handleTap(toCanvas(event))
    if (current?.type === 'resizeNote' && current.moved && sizeOverride?.id === current.id) {
      const size = cancelled ? sizeOverride.size : dragSize(current, toCanvas(event))
      const { width, height } = current.origin
      // The override stays until the stored size changes; a size that does not change it never would.
      if (size.width === width && size.height === height) setSizeOverride(null)
      else {
        setSizeOverride({ ...sizeOverride, size })
        onResizeNote(current.id, size)
      }
    }
    if (current?.type === 'move') {
      const note = current.what === 'note'
      const move = note ? onMoveNote : onMoveToken
      const tapped = shownNotes.find((candidate) => note && candidate.id === current.id)
      if (!current.moved && !cancelled && tapped && onNoteCheck(view, tapped, toCanvas(event))) {
        onToggleNoteDone(current.id)
      } else if (!current.moved) {
        if (!cancelled) {
          const picked =
            (note ? selectedNoteId : selectedTokenId) === current.id ? null : current.id
          if (note) onSelectNote(picked)
          else onSelectToken(picked)
          // Focus goes along, so that the keys work on what was tapped.
          if (picked) focusButton(`[data-${current.what}="${picked}"]`)
        }
      } else if (override?.id === current.id) {
        // The override stays until what is stored changes, so nothing jumps back.
        if (cancelled) {
          move(current.id, override.position)
        } else {
          // Taken from this event: the last move may not have been rendered into `override` yet.
          const position = dragPosition(current, toCanvas(event))
          setOverride({ ...override, position })
          move(current.id, position)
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

  function handleNoteKeyDown(event: KeyboardEvent, note: MapNote) {
    // While running a session notes stay where they are.
    if (!editing) return
    if (event.key === 'Delete' || event.key === 'Backspace') {
      event.preventDefault()
      const button = event.currentTarget
      const next = button.nextElementSibling ?? button.previousElementSibling
      if (next instanceof HTMLElement) next.focus()
      onDeleteNote(note.id)
      return
    }
    const step = ARROW_KEYS[event.key]
    if (!step) return
    event.preventDefault()
    freezeView()
    if (event.shiftKey) onGrowNote(note.id, step)
    else onNudgeNote(note.id, step)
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
            aria-label={
              token.faded
                ? t(token.kind === 'item' ? 'map.token.pickedUpName' : 'map.token.slainName', {
                    name: token.name,
                  })
                : token.name
            }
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
        {notes.map((note) => (
          <button
            key={note.id}
            data-note={note.id}
            type="button"
            aria-label={
              note.text.trim() ? t('map.note.label', { text: note.text }) : t('map.note.empty')
            }
            aria-description={t(editing ? 'map.note.hint' : 'map.note.runHint', {
              state: t(note.done ? 'map.note.done' : 'map.note.open'),
            })}
            aria-pressed={note.id === selectedNoteId}
            onFocus={() => {
              setFocusedId(note.id)
              onSelectNote(note.id)
            }}
            onBlur={() => setFocusedId(null)}
            // Pressed with the keyboard: the same as a tap on the note's box.
            onClick={() => onToggleNoteDone(note.id)}
            onKeyDown={(event) => handleNoteKeyDown(event, note)}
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
