import type { Cell, CellRect } from '../../db/plan'
import { GRID_SIZE } from '../../db/placements'
import type { PlanDraft } from './editTools'
import type { Edge, FloorPlan, PlanSelection } from './plan'
import type { View } from './view'

export type PlanScene = {
  view: View
  plan: FloorPlan
  selection: PlanSelection | null
  draft: PlanDraft | null
  colors: { foreground: string; background: string; focus: string }
}

/** Walls are sized in screen pixels, like tokens: zooming does not thicken them. */
export const WALL_WIDTH = 3
/** Side length of the squares on the walls of the selected room. */
export const HANDLE_SIZE = 8
const DASH = [6, 4]

type Box = { x: number; y: number; width: number; height: number }

/** Screen rectangle of a rectangle of cells. */
function boxOf(view: View, rect: CellRect): Box {
  const cell = GRID_SIZE * view.scale
  return {
    x: view.x + rect.x * cell,
    y: view.y + rect.y * cell,
    width: rect.width * cell,
    height: rect.height * cell,
  }
}

/**
 * Paints the floors and walls of rooms and hallways. Goes under the grid.
 *
 * All walls are stroked first and all floors filled on top, a little inside
 * their walls. A wall that runs through another room or hallway is thereby
 * painted over, so overlapping spaces become one; a wall between two spaces
 * that merely touch survives.
 */
export function drawSpaces(ctx: CanvasRenderingContext2D, { view, plan, colors }: PlanScene) {
  const boxes = [...plan.rooms, ...plan.hallways.flatMap((hallway) => hallway.legs)].map((rect) =>
    boxOf(view, rect),
  )
  if (boxes.length === 0) return

  ctx.beginPath()
  for (const box of boxes) ctx.rect(box.x, box.y, box.width, box.height)
  ctx.lineWidth = WALL_WIDTH
  ctx.strokeStyle = colors.foreground
  ctx.stroke()

  // One path for all floors, so that where two overlap the tint is not applied twice.
  ctx.beginPath()
  for (const box of boxes) {
    ctx.rect(
      box.x + WALL_WIDTH / 2,
      box.y + WALL_WIDTH / 2,
      box.width - WALL_WIDTH,
      box.height - WALL_WIDTH,
    )
  }
  ctx.fillStyle = colors.background
  ctx.fill()
  ctx.globalAlpha = 0.14
  ctx.fillStyle = colors.foreground
  ctx.fill()
  ctx.globalAlpha = 1
}

/** What a room goes by on the map: its number, and its name if it has one. */
export function roomLabel(room: { number: number; name?: string }): string {
  return room.name ? `${room.number} · ${room.name}` : String(room.number)
}

const ROOM_LABEL_FONT = '600 13px system-ui, sans-serif'
/** Rooms that are shown smaller than this, in screen pixels, go without their label. */
const MIN_LABELLED = { width: 28, height: 24 }

/**
 * Writes every room's number and name into its top-left corner, cut off at the
 * room's walls. Goes over the grid and under doors, stairs and tokens.
 */
export function drawRoomLabels(ctx: CanvasRenderingContext2D, scene: PlanScene) {
  const { view, plan, selection, colors } = scene
  ctx.font = ROOM_LABEL_FONT
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  for (const room of plan.rooms) {
    const box = boxOf(view, room)
    if (box.width < MIN_LABELLED.width || box.height < MIN_LABELLED.height) continue
    const selected = selection?.kind === 'room' && selection.id === room.id
    ctx.save()
    ctx.beginPath()
    ctx.rect(
      box.x + WALL_WIDTH,
      box.y + WALL_WIDTH,
      box.width - WALL_WIDTH * 2,
      box.height - WALL_WIDTH * 2,
    )
    ctx.clip()
    ctx.globalAlpha = selected ? 1 : 0.85
    ctx.fillStyle = selected ? colors.focus : colors.foreground
    ctx.fillText(roomLabel(room), box.x + 8, box.y + 7)
    ctx.restore()
  }
  ctx.globalAlpha = 1
}

/** Paints what stands on the floors: stairs and doors, the selection and the preview. */
export function drawFixtures(ctx: CanvasRenderingContext2D, scene: PlanScene) {
  const { view, plan, selection, draft, colors } = scene
  const selected = (kind: PlanSelection['kind'], id: string) =>
    selection?.kind === kind && selection.id === id

  for (const stairs of plan.stairs) {
    const color = selected('stairs', stairs.id) ? colors.focus : colors.foreground
    drawStairs(ctx, scene, stairs.cell, stairs.up, color)
  }
  for (const door of plan.doors) {
    drawDoor(ctx, scene, door.edge, selected('door', door.id) ? colors.focus : colors.foreground)
  }

  ctx.strokeStyle = colors.focus
  ctx.lineWidth = WALL_WIDTH
  for (const hallway of plan.hallways) {
    if (!selected('hallway', hallway.id)) continue
    for (const leg of hallway.legs) strokeBox(ctx, boxOf(view, leg))
  }
  for (const room of plan.rooms) {
    if (!selected('room', room.id)) continue
    const box = boxOf(view, room)
    strokeBox(ctx, box)
    // A square on every corner and wall: where the room can be dragged to resize it.
    ctx.fillStyle = colors.background
    ctx.lineWidth = 2
    for (const fx of [0, 0.5, 1]) {
      for (const fy of [0, 0.5, 1]) {
        if (fx === 0.5 && fy === 0.5) continue
        const x = box.x + box.width * fx - HANDLE_SIZE / 2
        const y = box.y + box.height * fy - HANDLE_SIZE / 2
        ctx.fillRect(x, y, HANDLE_SIZE, HANDLE_SIZE)
        ctx.strokeRect(x, y, HANDLE_SIZE, HANDLE_SIZE)
      }
    }
    ctx.lineWidth = WALL_WIDTH
  }

  if (draft) drawDraft(ctx, scene, draft)
}

function drawDraft(ctx: CanvasRenderingContext2D, scene: PlanScene, draft: PlanDraft) {
  const { view, colors } = scene
  // Faint if letting go here would create nothing.
  ctx.globalAlpha = draft.valid ? 1 : 0.35
  if (draft.type === 'door') {
    drawDoor(ctx, scene, draft.edge, colors.focus)
  } else if (draft.type === 'stairs') {
    drawStairs(ctx, scene, draft.cell, draft.up, colors.focus)
  } else {
    const boxes = (draft.type === 'room' ? [draft.rect] : draft.legs).map((rect) =>
      boxOf(view, rect),
    )
    ctx.beginPath()
    for (const box of boxes) ctx.rect(box.x, box.y, box.width, box.height)
    ctx.fillStyle = colors.focus
    ctx.globalAlpha *= 0.2
    ctx.fill()
    ctx.globalAlpha /= 0.2
    ctx.setLineDash(DASH)
    ctx.lineWidth = 2
    ctx.strokeStyle = colors.focus
    ctx.stroke()
    ctx.setLineDash([])
  }
  ctx.globalAlpha = 1
}

function strokeBox(ctx: CanvasRenderingContext2D, box: Box) {
  ctx.strokeRect(box.x, box.y, box.width, box.height)
}

/** A door is a slab lying in its wall, in the middle of the cell's edge. */
function drawDoor(
  ctx: CanvasRenderingContext2D,
  { view, colors }: PlanScene,
  edge: Edge,
  color: string,
) {
  const cell = GRID_SIZE * view.scale
  const length = cell * 0.6
  const thickness = Math.max(6, cell * 0.2)
  const x = view.x + edge.x * cell
  const y = view.y + edge.y * cell
  const box = edge.vertical
    ? { x: x - thickness / 2, y: y + (cell - length) / 2, width: thickness, height: length }
    : { x: x + (cell - length) / 2, y: y - thickness / 2, width: length, height: thickness }

  ctx.fillStyle = colors.background
  ctx.fillRect(box.x, box.y, box.width, box.height)
  ctx.lineWidth = 2
  ctx.strokeStyle = color
  strokeBox(ctx, box)
}

/** Stairs fill a cell with steps, and an arrowhead that says which way they lead. */
function drawStairs(
  ctx: CanvasRenderingContext2D,
  { view, colors }: PlanScene,
  at: Cell,
  up: boolean,
  color: string,
) {
  const cell = GRID_SIZE * view.scale
  const inset = cell * 0.1
  const box = {
    x: view.x + at.x * cell + inset,
    y: view.y + at.y * cell + inset,
    width: cell - inset * 2,
    height: cell - inset * 2,
  }
  const STEPS = 5

  ctx.fillStyle = colors.background
  ctx.fillRect(box.x, box.y, box.width, box.height)
  ctx.beginPath()
  ctx.rect(box.x, box.y, box.width, box.height)
  for (let step = 1; step < STEPS; step++) {
    const y = box.y + (box.height * step) / STEPS
    ctx.moveTo(box.x, y)
    ctx.lineTo(box.x + box.width, y)
  }
  ctx.lineWidth = 1.5
  ctx.strokeStyle = color
  ctx.stroke()

  // Pointing to the top of the screen for up, to the bottom for down.
  const centerX = box.x + box.width / 2
  const centerY = box.y + box.height / 2
  const reach = box.width * 0.28 * (up ? -1 : 1)
  ctx.beginPath()
  ctx.moveTo(centerX, centerY + reach)
  ctx.lineTo(centerX + Math.abs(reach), centerY - reach)
  ctx.lineTo(centerX - Math.abs(reach), centerY - reach)
  ctx.closePath()
  ctx.fillStyle = color
  ctx.fill()
  ctx.lineWidth = 2
  ctx.strokeStyle = colors.background
  ctx.stroke()
}
