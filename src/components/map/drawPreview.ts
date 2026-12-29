import { GRID_SIZE } from '../../db/placements'
import { drawFixtures, drawSpaces } from './drawPlan'
import { boundsOf, type FloorPlan } from './plan'
import { mapToScreen } from './view'

export type PreviewScene = {
  /** Size of the canvas in CSS pixels. */
  width: number
  height: number
  plan: FloorPlan
  /** Who stands on the floor, in map coordinates. */
  tokens: { x: number; y: number; color: string }[]
  colors: { foreground: string; background: string; focus: string }
}

const MARGIN = 8
const DOT_RADIUS = 3

/**
 * Paints a floor small, to recognise a map by: its rooms and connections
 * fitted to the canvas, and a dot for everyone on it. No grid, no names.
 */
export function drawPreview(ctx: CanvasRenderingContext2D, scene: PreviewScene): void {
  const { width, height, plan, tokens, colors } = scene
  ctx.clearRect(0, 0, width, height)
  const cells = boundsOf(plan)
  if (!cells) return

  const bounds = {
    x: cells.x * GRID_SIZE,
    y: cells.y * GRID_SIZE,
    width: cells.width * GRID_SIZE,
    height: cells.height * GRID_SIZE,
  }
  // Not `fitView`: that keeps to the zoom range of the map screen, and a preview is far smaller.
  const scale = Math.min(
    1,
    (width - 2 * MARGIN) / bounds.width,
    (height - 2 * MARGIN) / bounds.height,
  )
  const view = {
    scale,
    x: width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: height / 2 - (bounds.y + bounds.height / 2) * scale,
  }
  const planScene = { view, plan, selection: null, draft: null, colors }
  drawSpaces(ctx, planScene)
  drawFixtures(ctx, planScene)

  for (const token of tokens) {
    const { x, y } = mapToScreen(view, token)
    ctx.beginPath()
    ctx.arc(x, y, DOT_RADIUS, 0, Math.PI * 2)
    ctx.fillStyle = token.color
    ctx.fill()
  }
}
