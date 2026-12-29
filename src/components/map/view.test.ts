import { expect, test } from 'vitest'
import {
  centerOn,
  FIT_MAX_SCALE,
  fitView,
  INITIAL_VIEW,
  mapToScreen,
  MAX_SCALE,
  MIN_SCALE,
  panBy,
  screenToMap,
  zoomAt,
  type View,
} from './view'

const view: View = { x: 40, y: -10, scale: 2 }

test('zooming keeps the map point under the anchor in place', () => {
  const anchor = { x: 300, y: 200 }
  const before = screenToMap(view, anchor)

  const zoomed = zoomAt(view, anchor, 1.5)

  expect(zoomed.scale).toBe(3)
  expect(screenToMap(zoomed, anchor).x).toBeCloseTo(before.x)
  expect(screenToMap(zoomed, anchor).y).toBeCloseTo(before.y)
})

test('zoom stops at the limits', () => {
  expect(zoomAt(view, { x: 0, y: 0 }, 1000).scale).toBe(MAX_SCALE)
  expect(zoomAt(view, { x: 0, y: 0 }, 0.0001).scale).toBe(MIN_SCALE)
})

test('panning moves the map by screen pixels, whatever the zoom', () => {
  expect(panBy(view, { x: 5, y: 7 })).toEqual({ x: 45, y: -3, scale: 2 })
})

test('fitting shows everything, centred, clear of the edges, and never zoomed in too far', () => {
  const size = { width: 800, height: 600 }
  const insets = { top: 100, right: 0, bottom: 100, left: 0 }

  // Something large is scaled down until it fits what the insets leave.
  const large = fitView({ x: 0, y: 0, width: 1600, height: 400 }, size, insets)
  expect(large.scale).toBe(0.5)
  expect(mapToScreen(large, { x: 800, y: 200 })).toEqual({ x: 400, y: 300 })

  // Something small is centred but not blown up.
  const small = fitView({ x: 100, y: 100, width: 50, height: 50 }, size)
  expect(small.scale).toBe(FIT_MAX_SCALE)
  expect(mapToScreen(small, { x: 125, y: 125 })).toEqual({ x: 400, y: 300 })

  // Nothing to show, or nowhere to show it: the initial view.
  expect(fitView(null, size)).toEqual(INITIAL_VIEW)
  expect(fitView({ x: 0, y: 0, width: 10, height: 10 }, { width: 0, height: 0 })).toEqual(
    INITIAL_VIEW,
  )
})

test('centring keeps the zoom and brings a map point to the middle', () => {
  const view = centerOn({ x: 5, y: 5, scale: 2 }, { x: 100, y: 50 }, { width: 800, height: 600 })
  expect(view.scale).toBe(2)
  expect(mapToScreen(view, { x: 100, y: 50 })).toEqual({ x: 400, y: 300 })
})
