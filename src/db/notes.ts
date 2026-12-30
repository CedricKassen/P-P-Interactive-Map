import type { AppDatabase } from './database'
import { GRID_SIZE, type Point } from './placements'
import type { NoteDocType } from './schemas/note'

/** The size of a new note, in map coordinates: three cells by two. */
export const NOTE_SIZE = { width: GRID_SIZE * 3, height: GRID_SIZE * 2 }
/** A note never gets smaller than one cell either way. */
export const NOTE_MIN_SIZE = GRID_SIZE

/** The papers a note can be written on; the first is what a new note gets. Dark ink reads on all. */
export const NOTE_COLORS = [
  '#fde68a',
  '#fdba74',
  '#f9a8d4',
  '#d8b4fe',
  '#93c5fd',
  '#86efac',
] as const

export type NoteSize = { width: number; height: number }

const atLeastMin = (length: number) => Math.max(NOTE_MIN_SIZE, length)

type AddNoteOptions = {
  /** Chosen by the caller, who can then select the note before it has arrived from storage. */
  id: string
  adventureId: string
  mapId: string
  floor: number
  /** Where the middle of the note goes. */
  at: Point
}

/** Puts an empty, open note on a map. */
export async function addNote(
  db: AppDatabase,
  { id, adventureId, mapId, floor, at }: AddNoteOptions,
): Promise<void> {
  await db.notes.add({
    id,
    adventureId,
    mapId,
    floor,
    x: at.x - NOTE_SIZE.width / 2,
    y: at.y - NOTE_SIZE.height / 2,
    ...NOTE_SIZE,
    text: '',
    color: NOTE_COLORS[0],
    done: false,
    hidden: false,
    createdAt: new Date().toISOString(),
  })
}

/** Changes what a note says, its colour, whether it is dealt with, or whether it is shown. */
export type NoteChanges = Partial<Pick<NoteDocType, 'text' | 'color' | 'done' | 'hidden'>>

export async function updateNote(db: AppDatabase, id: string, changes: NoteChanges): Promise<void> {
  await db.notes.update(id, changes)
}

/**
 * Ticks an open note off and opens a completed one again, whichever it is
 * right now: two of these in quick succession cancel out, even when the caller
 * has not seen the result of the first yet.
 */
export async function toggleNoteDone(db: AppDatabase, id: string): Promise<void> {
  await db.notes
    .where('id')
    .equals(id)
    .modify((note) => {
      note.done = !note.done
    })
}

/** Shows or hides several notes at once. */
export async function setNotesHidden(
  db: AppDatabase,
  ids: string[],
  hidden: boolean,
): Promise<void> {
  await db.notes.where('id').anyOf(ids).modify({ hidden })
}

export async function moveNote(db: AppDatabase, id: string, to: Point): Promise<void> {
  await db.notes.update(id, { x: to.x, y: to.y })
}

/** Moves a note relative to wherever it is stored right now (see `nudgePlacement`). */
export async function nudgeNote(db: AppDatabase, id: string, by: Point): Promise<void> {
  await db.notes
    .where('id')
    .equals(id)
    .modify((note) => {
      note.x += by.x
      note.y += by.y
    })
}

export async function resizeNote(db: AppDatabase, id: string, size: NoteSize): Promise<void> {
  await db.notes.update(id, { width: atLeastMin(size.width), height: atLeastMin(size.height) })
}

/** Makes a note wider/taller (or, with negative numbers, smaller) than it is stored right now. */
export async function growNote(db: AppDatabase, id: string, by: Point): Promise<void> {
  await db.notes
    .where('id')
    .equals(id)
    .modify((note) => {
      note.width = atLeastMin(note.width + by.x)
      note.height = atLeastMin(note.height + by.y)
    })
}

export async function deleteNote(db: AppDatabase, id: string): Promise<void> {
  await db.notes.delete(id)
}
