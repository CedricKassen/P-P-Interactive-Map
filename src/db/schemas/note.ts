/**
 * A sticky note on a map: something the game master wants to remember at a
 * place. Notes are for the game master only; the players never see them.
 *
 * `x`/`y` are the map coordinates of the note's top-left corner, on `floor` of
 * the map (see `PlacementDocType`), and `width`/`height` its size in the same
 * units: a note takes up a piece of the map, as a room does, but it does not
 * snap to the grid.
 * `done` tells a note that is dealt with from one that is still open. `hidden`
 * takes a note off the map without deleting it; it stays in the list of notes,
 * from where it can be shown again.
 */
export type NoteDocType = {
  id: string
  adventureId: string
  mapId: string
  floor: number
  x: number
  y: number
  width: number
  height: number
  text: string
  /** The colour of the paper, as a CSS hex colour. One of `NOTE_COLORS`, unless that list has changed. */
  color: string
  done: boolean
  hidden: boolean
  createdAt: string
}
