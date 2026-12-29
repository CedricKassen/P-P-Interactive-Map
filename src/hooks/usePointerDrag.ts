import { useRef, useState, type PointerEvent } from 'react'
import type { Point } from '../db/placements'

/** How far, in pixels, the pointer has to move before a press becomes a drag. */
const DRAG_SLOP = 6

/**
 * Dragging something out of a list with pointer events rather than HTML drag
 * and drop, so that it works the same with mouse, pen and touch.
 *
 * Spread `handlers(item)` on the element to drag by. While a drag is on,
 * `drag` says what is dragged and where the pointer is in the window; paint a
 * ghost there. `onDrop` gets the window position it was let go at. The
 * element should have `touch-action: none`, or a touch drag scrolls the page.
 */
export function usePointerDrag<T>(onDrop: (item: T, at: Point) => void) {
  const press = useRef<{ item: T; from: Point } | null>(null)
  const [drag, setDrag] = useState<{ item: T; at: Point } | null>(null)
  const dragged = useRef(false)

  const end = () => {
    press.current = null
    setDrag(null)
  }

  return {
    drag,
    /**
     * A drag ends with a click on the element it started on. Ask this first in
     * its click handler: true means the click belongs to a drag and is to be ignored.
     */
    wasDrag() {
      const was = dragged.current
      dragged.current = false
      return was
    },
    handlers: (item: T) => ({
      onPointerDown(event: PointerEvent<HTMLElement>) {
        if (event.button !== 0) return
        dragged.current = false
        press.current = { item, from: { x: event.clientX, y: event.clientY } }
        try {
          // Keeps the events coming to this element once the pointer has left it,
          // which with a small handle and a quick hand is at the first movement.
          event.currentTarget.setPointerCapture(event.pointerId)
        } catch {
          // Not every environment can capture every pointer.
        }
      },
      onPointerMove(event: PointerEvent<HTMLElement>) {
        const pressed = press.current
        if (!pressed) return
        const at = { x: event.clientX, y: event.clientY }
        if (!drag && Math.hypot(at.x - pressed.from.x, at.y - pressed.from.y) <= DRAG_SLOP) return
        setDrag({ item: pressed.item, at })
      },
      onPointerUp(event: PointerEvent<HTMLElement>) {
        if (drag) {
          dragged.current = true
          onDrop(drag.item, { x: event.clientX, y: event.clientY })
        }
        end()
      },
      onPointerCancel: end,
    }),
  }
}
