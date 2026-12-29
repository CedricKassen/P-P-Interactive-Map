import type { Point } from '../../db/placements'

/**
 * How the map is shown on screen: map point (0, 0) sits at screen offset
 * (`x`, `y`) of the canvas, and one map unit is `scale` pixels.
 */
export type View = { x: number; y: number; scale: number }

export const INITIAL_VIEW: View = { x: 0, y: 0, scale: 1 }
export const MIN_SCALE = 0.2
export const MAX_SCALE = 5

/** Zooms by `factor`, keeping the map point under screen point `anchor` where it is. */
export function zoomAt(view: View, anchor: Point, factor: number): View {
  const scale = Math.min(MAX_SCALE, Math.max(MIN_SCALE, view.scale * factor))
  const ratio = scale / view.scale
  return {
    scale,
    x: anchor.x - (anchor.x - view.x) * ratio,
    y: anchor.y - (anchor.y - view.y) * ratio,
  }
}

export function panBy(view: View, delta: Point): View {
  return { ...view, x: view.x + delta.x, y: view.y + delta.y }
}

export function screenToMap(view: View, point: Point): Point {
  return { x: (point.x - view.x) / view.scale, y: (point.y - view.y) / view.scale }
}

export function mapToScreen(view: View, point: Point): Point {
  return { x: view.x + point.x * view.scale, y: view.y + point.y * view.scale }
}
