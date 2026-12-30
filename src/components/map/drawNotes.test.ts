import { expect, test } from 'vitest'
import { noteAt, noteLines, onNoteCheck, onNoteHandle } from './drawNotes'

/** Seven pixels a character: a note 150 wide then holds 19 characters a line. */
const widthOf = (text: string) => text.length * 7
const size = { width: 150, height: 100 }

test('a note breaks its text between words, and long words where it ends', () => {
  expect(noteLines('Trap under the big rug', size, widthOf)).toEqual(['Trap under the big', 'rug'])
  expect(noteLines('one\n\ntwo', size, widthOf)).toEqual(['one', '', 'two'])
  expect(noteLines('a Supercalifragilisticexpi word', size, widthOf)).toEqual([
    'a',
    'Supercalifragilisti',
    'cexpi word',
  ])
})

test('how much fits on a note depends on its size', () => {
  const text = '1\n2\n3\n4\n5\n6\n7'
  expect(noteLines(text, size, widthOf)).toEqual(['1', '2', '3…'])
  expect(noteLines(text, { width: 150, height: 160 }, widthOf)).toHaveLength(7)
  expect(noteLines('Trap under the big rug', { width: 300, height: 100 }, widthOf)).toHaveLength(1)
  // The smallest note has room for its box only.
  expect(noteLines(text, { width: 50, height: 50 }, widthOf)).toEqual([])
})

test('a note, its box and its corner are hit where they are painted, at any zoom', () => {
  const view = { x: 0, y: 0, scale: 2 }
  const note = (id: string, x: number, y: number) => ({
    id,
    x,
    y,
    ...size,
    floor: 0,
    text: '',
    color: '#fde68a',
    done: false,
  })
  const under = note('under', 100, 100)
  const notes = [under, note('over', 150, 100)]
  // At twice the size the note is twice as far from the corner, and twice as big.
  expect(noteAt(view, notes, { x: 350, y: 300 })?.id).toBe('over')
  expect(noteAt(view, notes, { x: 250, y: 300 })?.id).toBe('under')
  expect(noteAt(view, notes, { x: 250, y: 410 })).toBeUndefined()
  // The box is in the bottom left corner, the handle on the bottom right one.
  expect(onNoteCheck(view, under, { x: 230, y: 370 })).toBe(true)
  expect(onNoteCheck(view, under, { x: 300, y: 370 })).toBe(false)
  expect(onNoteHandle(view, under, { x: 497, y: 404 }, 8)).toBe(true)
  expect(onNoteHandle(view, under, { x: 470, y: 400 }, 8)).toBe(false)
})
