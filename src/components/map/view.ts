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

export type Bounds = { x: number; y: number; width: number; height: number }
export type Insets = { top: number; right: number; bottom: number; left: number }

/** Fitting never zooms in further than this: one small room should not fill the screen. */
export const FIT_MAX_SCALE = 1.25

/**
 * The view that shows all of `bounds` (in map coordinates) centred in a canvas
 * of `size`, keeping clear of what lies over its edges (`insets`, in pixels).
 * With nothing to show, or no room to show it in, the initial view.
 */
export function fitView(
  bounds: Bounds | null,
  size: { width: number; height: number },
  insets: Insets = { top: 0, right: 0, bottom: 0, left: 0 },
): View {
  const width = size.width - insets.left - insets.right
  const height = size.height - insets.top - insets.bottom
  if (!bounds || width <= 0 || height <= 0) return INITIAL_VIEW
  const scale = Math.min(
    FIT_MAX_SCALE,
    Math.max(MIN_SCALE, Math.min(width / bounds.width, height / bounds.height)),
  )
  return {
    scale,
    x: insets.left + width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: insets.top + height / 2 - (bounds.y + bounds.height / 2) * scale,
  }
}

/** The part of the map, in map coordinates, that a canvas of `size` shows. */
export function visibleBounds(view: View, size: { width: number; height: number }): Bounds {
  const { x, y } = screenToMap(view, { x: 0, y: 0 })
  return { x, y, width: size.width / view.scale, height: size.height / view.scale }
}

/**
 * The view that shows all of `bounds` centred in a canvas of `size` and as
 * large as it goes: what another screen shows, on this one. Unlike `fitView`
 * it zooms in as far as that takes.
 */
export function showBounds(bounds: Bounds, size: { width: number; height: number }): View {
  if (bounds.width <= 0 || bounds.height <= 0 || size.width <= 0 || size.height <= 0)
    return INITIAL_VIEW
  const scale = Math.min(
    MAX_SCALE,
    Math.max(MIN_SCALE, Math.min(size.width / bounds.width, size.height / bounds.height)),
  )
  return {
    scale,
    x: size.width / 2 - (bounds.x + bounds.width / 2) * scale,
    y: size.height / 2 - (bounds.y + bounds.height / 2) * scale,
  }
}

/** The view at the same zoom with map point `point` in the middle of a canvas of `size`. */
export function centerOn(view: View, point: Point, size: { width: number; height: number }): View {
  return {
    ...view,
    x: size.width / 2 - point.x * view.scale,
    y: size.height / 2 - point.y * view.scale,
  }
}
