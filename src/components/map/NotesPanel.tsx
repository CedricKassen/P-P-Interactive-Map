import { useTranslation } from 'react-i18next'
import type { NoteDocType } from '../../db/schemas/note'

type NotesPanelProps = {
  /** The notes of the map on all floors, hidden ones included. */
  notes: NoteDocType[]
  /** The floor that is shown: notes on other floors say where they are. */
  floor: number
  selectedId: string | null
  /** A note was picked: show where it is. */
  onLocate: (note: NoteDocType) => void
  onSetDone: (note: NoteDocType, done: boolean) => void
  onSetHidden: (note: NoteDocType, hidden: boolean) => void
  /** Shows every hidden note again, or hides every note that is shown. */
  onSetAllHidden: (hidden: boolean) => void
  /** Left out where notes cannot be added: while running a session. */
  onAdd?: () => void
  /** Set while this screen shows no notes at all, whatever each of them says: undoes that. */
  onSwitchOn?: () => void
}

/**
 * Every note of the map, whether the map shows it or not: this is where a
 * hidden note is found and shown again, where all of them are hidden or shown
 * at once, and where notes are ticked off without looking for them on the map.
 */
export function NotesPanel({
  notes,
  floor,
  selectedId,
  onLocate,
  onSetDone,
  onSetHidden,
  onSetAllHidden,
  onAdd,
  onSwitchOn,
}: NotesPanelProps) {
  const { t } = useTranslation()
  /** What a note goes by in a list: its first line. */
  const nameOf = (note: NoteDocType) =>
    note.text.trim().split('\n')[0]!.slice(0, 60) || t('map.note.empty')

  return (
    <div className="notes-panel">
      {onSwitchOn && (
        <>
          <p role="status">{t('map.notes.switchedOff')}</p>
          <button type="button" onClick={onSwitchOn}>
            {t('map.notes.switchOn')}
          </button>
        </>
      )}
      {notes.length === 0 ? (
        <p>{t('map.notes.none')}</p>
      ) : (
        <ul>
          {notes.map((note) => {
            const name = nameOf(note)
            return (
              <li
                key={note.id}
                data-done={note.done ? '' : undefined}
                data-hidden={note.hidden ? '' : undefined}
              >
                <input
                  type="checkbox"
                  checked={note.done}
                  aria-label={t('map.notes.doneLabel', { text: name })}
                  onChange={(event) => onSetDone(note, event.target.checked)}
                />
                <button
                  type="button"
                  className="tray-item"
                  aria-current={note.id === selectedId || undefined}
                  aria-label={t('map.notes.locate', { text: name })}
                  onClick={() => onLocate(note)}
                >
                  <span aria-hidden="true">{name}</span>
                  {note.floor !== floor && (
                    <small>{t('map.floor.name', { number: note.floor })}</small>
                  )}
                </button>
                <button
                  type="button"
                  aria-label={t(note.hidden ? 'map.notes.showLabel' : 'map.notes.hideLabel', {
                    text: name,
                  })}
                  onClick={() => onSetHidden(note, !note.hidden)}
                >
                  {t(note.hidden ? 'map.notes.show' : 'map.notes.hide')}
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {notes.some((note) => !note.hidden) && (
        <button type="button" onClick={() => onSetAllHidden(true)}>
          {t('map.notes.hideAll')}
        </button>
      )}
      {notes.some((note) => note.hidden) && (
        <button type="button" onClick={() => onSetAllHidden(false)}>
          {t('map.notes.showAll')}
        </button>
      )}
      {onAdd && (
        <button type="button" onClick={onAdd}>
          {t('map.notes.add')}
        </button>
      )}
    </div>
  )
}
