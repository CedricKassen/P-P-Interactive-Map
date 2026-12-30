import { GRID_SIZE, type Point } from '../../db/placements'
import type { PlacementKind } from '../../db/schemas/placement'
import { drawNote, type MapNote } from './drawNotes'
import { drawFixtures, drawRoomLabels, drawSpaces, type PlanScene } from './drawPlan'
import { mapToScreen, type View } from './view'

export type MapToken = Point & {
  id: string
  kind: PlacementKind
  name: string
  color: string
  /** The floor of the map the token stands on. */
  floor: number
  /** A slain enemy or an item that was picked up: still there, but done with. */
  faded?: boolean
}

export type Scene = PlanScene & {
  /** Size of the canvas in CSS pixels. */
  width: number
  height: number
  view: View
  tokens: MapToken[]
  /** The game master's notes on this floor. */
  notes: MapNote[]
  /** The token or note that has keyboard focus, if any. */
  focusedId: string | null
  selectedNoteId: string | null
  /** Whether the selected note shows the corner it is resized by. */
  resizableNotes: boolean
  /** The token that was picked, by pointer or keyboard, to act on. */
  selectedTokenId: string | null
  colors: { foreground: string; background: string; focus: string }
}

/** Tokens are sized in screen pixels: zooming changes distances, not token sizes. */
export const TOKEN_RADIUS = 18
/** Distance from a token's centre down to the top of its name. */
export const LABEL_OFFSET = TOKEN_RADIUS * Math.SQRT2 + 4
const SELECTION_RADIUS = TOKEN_RADIUS * Math.SQRT2 + 3
/** How much of its colour a faded token keeps. */
const FADED = 0.3
const LABEL_FONT = '14px system-ui, sans-serif'

/**
 * Paints one frame, bottom to top: rooms and hallways, the grid, the rooms'
 * numbers, doors and stairs, the notes, then the tokens in order (later ones on top).
 */
export function drawMap(ctx: CanvasRenderingContext2D, scene: Scene): void {
  ctx.clearRect(0, 0, scene.width, scene.height)
  drawSpaces(ctx, scene)
  drawGrid(ctx, scene)
  drawRoomLabels(ctx, scene)
  drawFixtures(ctx, scene)
  for (const note of scene.notes) drawNote(ctx, scene, note)
  for (const token of scene.tokens) drawToken(ctx, scene, token)
}

function drawGrid(ctx: CanvasRenderingContext2D, { width, height, view, colors }: Scene) {
  const cell = GRID_SIZE * view.scale
  /** Screen position of the first grid line at or after the canvas edge. */
  const first = (offset: number) => ((offset % cell) + cell) % cell

  ctx.beginPath()
  for (let x = first(view.x); x <= width; x += cell) {
    // Centred on a pixel, so a one pixel line stays crisp.
    const crisp = Math.round(x) + 0.5
    ctx.moveTo(crisp, 0)
    ctx.lineTo(crisp, height)
  }
  for (let y = first(view.y); y <= height; y += cell) {
    const crisp = Math.round(y) + 0.5
    ctx.moveTo(0, crisp)
    ctx.lineTo(width, crisp)
  }
  ctx.globalAlpha = 0.25
  ctx.lineWidth = 1
  ctx.strokeStyle = colors.foreground
  ctx.stroke()
  ctx.globalAlpha = 1
}

function drawToken(ctx: CanvasRenderingContext2D, scene: Scene, token: MapToken) {
  const { x, y } = mapToScreen(scene.view, token)
  const focused = token.id === scene.focusedId

  ctx.beginPath()
  if (token.kind === 'player') {
    ctx.arc(x, y, TOKEN_RADIUS, 0, Math.PI * 2)
  } else if (token.kind === 'item') {
    // Items are squares, a little smaller than whoever might pick them up.
    const half = TOKEN_RADIUS * 0.8
    ctx.rect(x - half, y - half, half * 2, half * 2)
  } else {
    // Enemies are diamonds, so they differ from players by more than colour.
    const reach = TOKEN_RADIUS * Math.SQRT2
    ctx.moveTo(x, y - reach)
    ctx.lineTo(x + reach, y)
    ctx.lineTo(x, y + reach)
    ctx.lineTo(x - reach, y)
    ctx.closePath()
  }
  ctx.fillStyle = token.color
  if (token.faded) ctx.globalAlpha = FADED
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.lineWidth = focused ? 4 : 2
  ctx.strokeStyle = focused ? scene.colors.focus : scene.colors.foreground
  if (token.faded && !focused) {
    // Not by its paleness alone: a faded token is also crossed out, with a dashed outline.
    ctx.setLineDash([3, 3])
    ctx.stroke()
    ctx.setLineDash([])
    const reach = TOKEN_RADIUS * 0.5
    ctx.beginPath()
    ctx.moveTo(x - reach, y - reach)
    ctx.lineTo(x + reach, y + reach)
    ctx.moveTo(x + reach, y - reach)
    ctx.lineTo(x - reach, y + reach)
  }
  ctx.stroke()

  if (token.id === scene.selectedTokenId) {
    // A dashed ring: the selection is told apart from focus by more than colour.
    ctx.beginPath()
    ctx.arc(x, y, SELECTION_RADIUS, 0, Math.PI * 2)
    ctx.setLineDash([6, 4])
    ctx.lineWidth = 2
    ctx.strokeStyle = scene.colors.focus
    ctx.stroke()
    ctx.setLineDash([])
  }

  ctx.font = LABEL_FONT
  ctx.textAlign = 'center'
  ctx.textBaseline = 'top'
  // A halo in the background colour keeps the name readable on top of grid lines.
  ctx.lineWidth = 3
  ctx.strokeStyle = scene.colors.background
  ctx.strokeText(token.name, x, y + LABEL_OFFSET)
  ctx.fillStyle = scene.colors.foreground
  if (token.faded) ctx.globalAlpha = 0.6
  ctx.fillText(token.name, x, y + LABEL_OFFSET)
  ctx.globalAlpha = 1
}

/** The topmost token under a screen position, if any. */
export function tokenAt(view: View, tokens: MapToken[], screen: Point): MapToken | undefined {
  return tokens.findLast((token) => {
    const at = mapToScreen(view, token)
    // A little slack makes tokens easier to grab, especially by touch.
    return Math.hypot(at.x - screen.x, at.y - screen.y) <= TOKEN_RADIUS + 4
  })
}
