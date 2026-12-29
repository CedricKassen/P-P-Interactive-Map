import { expect, test } from 'vitest'
import { MAX_SCALE, MIN_SCALE, panBy, screenToMap, zoomAt, type View } from './view'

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
