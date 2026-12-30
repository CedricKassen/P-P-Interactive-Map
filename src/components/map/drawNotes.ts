import type { Point } from '../../db/placements'
import { mapToScreen, type View } from './view'

export type NoteSize = { width: number; height: number }

/**
 * A sticky note as the map shows it. `x`/`y` is its top-left corner and its
 * size is in map coordinates too: a note is part of the map and zooms with it,
 * writing included.
 */
export type MapNote = Point &
  NoteSize & {
    id: string
    floor: number
    text: string
    /** The colour of the paper. */
    color: string
    done: boolean
  }

// Everything on a note is measured in map coordinates.
const PADDING = 8
const FOLD = 14
const LINE_HEIGHT = 16
const NOTE_FONT = '13px system-ui, sans-serif'
/** Side length of the box that ticks a note off, in its bottom left corner. */
const CHECK_SIZE = 16
/** Side length, in screen pixels, of the square on the corner a selected note is resized by. */
const HANDLE_SIZE = 8
/** Ink does not follow the colour scheme: the paper is as light in the dark. */
const PAPER = { fold: 'rgb(0 0 0 / 0.18)', ink: '#1c1917' }
/** How much of its colour the paper of a completed note keeps. */
const DONE_ALPHA = 0.45

type NoteScene = {
  view: View
  /** The note that has keyboard focus, if any. */
  focusedId: string | null
  selectedNoteId: string | null
  /** Whether the selected note shows the corner it is resized by. */
  resizableNotes: boolean
  colors: { foreground: string; background: string; focus: string }
}

/**
 * Breaks a text into the lines that fit on a note of a size, above the box
 * that ticks it off. What does not fit is cut off, and the last line says so
 * with an ellipsis.
 */
export function noteLines(
  text: string,
  size: NoteSize,
  widthOf: (text: string) => number,
): string[] {
  const available = size.width - PADDING * 2
  const maxLines = Math.floor((size.height - PADDING * 3 - CHECK_SIZE) / LINE_HEIGHT)
  if (maxLines < 1 || !text.trim()) return []

  const lines: string[] = []
  for (const paragraph of text.split('\n')) {
    let line = ''
    for (const word of paragraph.split(/\s+/).filter(Boolean)) {
      if (line && widthOf(`${line} ${word}`) <= available) {
        line = `${line} ${word}`
        continue
      }
      if (line) lines.push(line)
      // A word longer than the note is broken wherever the note ends.
      let rest = word
      while (rest.length > 1 && widthOf(rest) > available) {
        let fits = rest.length - 1
        while (fits > 1 && widthOf(rest.slice(0, fits)) > available) fits--
        lines.push(rest.slice(0, fits))
        rest = rest.slice(fits)
      }
      line = rest
    }
    lines.push(line)
  }
  if (lines.length <= maxLines) return lines

  let last = lines[maxLines - 1]!
  while (last && widthOf(`${last}…`) > available) last = last.slice(0, -1)
  return [...lines.slice(0, maxLines - 1), `${last}…`]
}

/** The box that ticks a note off, relative to the note's corner, in map coordinates. */
function checkBox(note: NoteSize) {
  return { x: PADDING, y: note.height - PADDING - CHECK_SIZE, size: CHECK_SIZE }
}

/**
 * Paints a note: a sheet with a folded corner, as much of its text as fits,
 * and a box to tick it off. A completed note is faded, struck through and
 * ticked, so it differs from an open one by more than colour.
 */
export function drawNote(ctx: CanvasRenderingContext2D, scene: NoteScene, note: MapNote): void {
  const { view, colors } = scene
  const corner = mapToScreen(view, note)
  const { width, height } = note
  const selected = note.id === scene.selectedNoteId
  const focused = note.id === scene.focusedId
  /** A length of screen pixels in the note's own, zoomed, coordinates. */
  const px = (pixels: number) => pixels / view.scale

  // From here on in map coordinates, with the note's corner at the origin.
  ctx.save()
  ctx.translate(corner.x, corner.y)
  ctx.scale(view.scale, view.scale)

  // The sheet, with its bottom right corner cut off where it is folded over.
  const fold = Math.min(FOLD, width / 2, height / 2)
  ctx.beginPath()
  ctx.moveTo(0, 0)
  ctx.lineTo(width, 0)
  ctx.lineTo(width, height - fold)
  ctx.lineTo(width - fold, height)
  ctx.lineTo(0, height)
  ctx.closePath()
  if (note.done) {
    // Faded towards whatever the map's background is, and still not see-through.
    ctx.fillStyle = colors.background
    ctx.fill()
    ctx.globalAlpha = DONE_ALPHA
  }
  ctx.fillStyle = note.color
  ctx.fill()
  ctx.globalAlpha = 1
  ctx.lineWidth = px(selected || focused ? 3 : 1)
  ctx.strokeStyle = selected || focused ? colors.focus : note.done ? colors.foreground : PAPER.ink
  if (selected && !focused) ctx.setLineDash([px(6), px(4)])
  ctx.stroke()
  ctx.setLineDash([])

  ctx.beginPath()
  ctx.moveTo(width, height - fold)
  ctx.lineTo(width - fold, height - fold)
  ctx.lineTo(width - fold, height)
  ctx.closePath()
  ctx.fillStyle = PAPER.fold
  ctx.fill()

  ctx.font = NOTE_FONT
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  // On a faded sheet the writing follows the colour scheme, as the sheet now nearly does.
  const ink = note.done ? colors.foreground : PAPER.ink
  ctx.fillStyle = ink
  ctx.strokeStyle = ink
  ctx.lineWidth = 1
  ctx.globalAlpha = note.done ? 0.6 : 1
  // An environment that cannot measure text gets an estimate.
  const widthOf = (text: string) => ctx.measureText(text)?.width ?? text.length * 7
  noteLines(note.text, note, widthOf).forEach((line, index) => {
    const top = PADDING + index * LINE_HEIGHT
    ctx.fillText(line, PADDING, top)
    if (note.done && line) {
      const middle = top + LINE_HEIGHT / 2
      ctx.beginPath()
      ctx.moveTo(PADDING, middle)
      ctx.lineTo(PADDING + widthOf(line), middle)
      ctx.stroke()
    }
  })
  ctx.globalAlpha = 1

  // The box that ticks the note off, where there is room for one.
  const box = checkBox(note)
  if (box.y >= PADDING / 2 && box.x + box.size <= width - PADDING / 2) {
    ctx.beginPath()
    ctx.rect(box.x, box.y, box.size, box.size)
    ctx.fillStyle = note.done ? colors.background : 'rgb(255 255 255 / 0.6)'
    ctx.fill()
    ctx.lineWidth = 1.5
    ctx.stroke()
    if (note.done) {
      ctx.beginPath()
      ctx.moveTo(box.x + 3, box.y + box.size / 2)
      ctx.lineTo(box.x + box.size * 0.42, box.y + box.size - 4)
      ctx.lineTo(box.x + box.size - 3, box.y + 3.5)
      ctx.lineWidth = 2.2
      ctx.stroke()
    }
  }
  ctx.restore()

  if (selected && scene.resizableNotes) {
    // Like the squares on the walls of a selected room, and as big at any zoom.
    const x = corner.x + width * view.scale - HANDLE_SIZE / 2
    const y = corner.y + height * view.scale - HANDLE_SIZE / 2
    ctx.fillStyle = colors.background
    ctx.fillRect(x, y, HANDLE_SIZE, HANDLE_SIZE)
    ctx.lineWidth = 2
    ctx.strokeStyle = colors.focus
    ctx.strokeRect(x, y, HANDLE_SIZE, HANDLE_SIZE)
  }
}

/** The topmost note under a screen position, if any. */
export function noteAt(view: View, notes: MapNote[], screen: Point): MapNote | undefined {
  return notes.findLast((note) => {
    const corner = mapToScreen(view, note)
    return (
      screen.x >= corner.x &&
      screen.x <= corner.x + note.width * view.scale &&
      screen.y >= corner.y &&
      screen.y <= corner.y + note.height * view.scale
    )
  })
}

/** Whether a screen position is on the box that ticks a note off, give or take `slack` pixels. */
export function onNoteCheck(view: View, note: MapNote, screen: Point, slack = 4): boolean {
  const box = checkBox(note)
  const corner = mapToScreen(view, { x: note.x + box.x, y: note.y + box.y })
  const side = box.size * view.scale
  return (
    screen.x >= corner.x - slack &&
    screen.x <= corner.x + side + slack &&
    screen.y >= corner.y - slack &&
    screen.y <= corner.y + side + slack
  )
}

/** Whether a screen position is within `reach` pixels of the corner a note is resized by. */
export function onNoteHandle(view: View, note: MapNote, screen: Point, reach: number): boolean {
  const corner = mapToScreen(view, { x: note.x + note.width, y: note.y + note.height })
  return Math.abs(screen.x - corner.x) <= reach && Math.abs(screen.y - corner.y) <= reach
}
