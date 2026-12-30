import { useTranslation } from 'react-i18next'
import type { NoteDocType } from '../../db/schemas/note'
import { Icon } from '../ui/Icon'

type NoteBarProps = {
  note: NoteDocType
  onSetDone: (done: boolean) => void
  onSetHidden: (hidden: boolean) => void
  onDeselect: () => void
}

/**
 * What can be done with the selected note while running a session: ticking it
 * off and taking it out of the way, each with a single tap. Writing, moving
 * and deleting notes is left to the editor.
 */
export function NoteBar({ note, onSetDone, onSetHidden, onDeselect }: NoteBarProps) {
  const { t } = useTranslation()
  const name = note.text.trim() || t('map.note.empty')

  return (
    <div
      className="token-bar note-bar"
      role="toolbar"
      aria-label={t('map.note.label', { text: name })}
    >
      <span className="token-bar-name">
        <Icon name="note" size={16} />
        <strong>{name}</strong>
      </span>
      <button type="button" aria-pressed={note.done} onClick={() => onSetDone(!note.done)}>
        <Icon name="check" size={16} />
        {t('map.note.done')}
      </button>
      <button type="button" onClick={() => onSetHidden(!note.hidden)}>
        {t(note.hidden ? 'map.note.show' : 'map.note.hide')}
      </button>
      <button
        type="button"
        className="icon-button"
        aria-label={t('map.token.deselect')}
        onClick={onDeselect}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
