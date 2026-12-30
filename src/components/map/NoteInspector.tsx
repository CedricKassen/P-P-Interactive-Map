import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { GRID_SIZE, type Point } from '../../db/placements'
import { NOTE_COLORS, NOTE_MIN_SIZE, type NoteChanges } from '../../db/notes'
import type { NoteDocType } from '../../db/schemas/note'

/** What the papers are called, in the order of `NOTE_COLORS`. */
const COLOR_NAMES = ['yellow', 'orange', 'pink', 'purple', 'blue', 'green'] as const

type NoteInspectorProps = {
  note: NoteDocType
  /** The note was only just stuck on: it is there to be written on, so its text takes the focus. */
  fresh: boolean
  onChange: (changes: NoteChanges) => void
  /** Makes the note larger (or, with negative numbers, smaller), in map coordinates. */
  onGrow: (by: Point) => void
  onDelete: () => void
}

/**
 * The selected note: what it says, whether it is dealt with, and whether the
 * map shows it. Takes the place of the floor plan's inspector.
 */
export function NoteInspector({ note, fresh, onChange, onGrow, onDelete }: NoteInspectorProps) {
  const { t } = useTranslation()
  // Sizes are stepped in cells, as those of rooms are, though a note can be any size.
  const stepper = (label: string, length: number, axis: 'x' | 'y') => (
    <div role="group" aria-label={label} className="stepper">
      <span>{label}</span>
      <div>
        <button
          type="button"
          className="icon-button"
          aria-label={t('map.inspector.smaller', { what: label })}
          disabled={length <= NOTE_MIN_SIZE}
          onClick={() => onGrow({ x: 0, y: 0, [axis]: -GRID_SIZE })}
        >
          −
        </button>
        <output>{Math.round((length / GRID_SIZE) * 10) / 10}</output>
        <button
          type="button"
          className="icon-button"
          aria-label={t('map.inspector.larger', { what: label })}
          onClick={() => onGrow({ x: 0, y: 0, [axis]: GRID_SIZE })}
        >
          +
        </button>
      </div>
    </div>
  )

  return (
    <section className="inspector" aria-labelledby="inspector-heading">
      <h2 id="inspector-heading">{t('map.note.heading')}</h2>

      {/* Keyed by what is stored: the field starts over when another note is selected or an undo rewrites this one. */}
      <NoteText
        key={`${note.id}:${note.text}`}
        text={note.text}
        autoFocus={fresh && note.text === ''}
        onCommit={(text) => onChange({ text })}
      />

      <div role="radiogroup" aria-label={t('map.note.color')} className="note-colors">
        <span>{t('map.note.color')}</span>
        <div>
          {NOTE_COLORS.map((color, index) => (
            <button
              key={color}
              type="button"
              role="radio"
              aria-checked={note.color === color}
              aria-label={t(`map.note.colors.${COLOR_NAMES[index]!}`)}
              style={{ backgroundColor: color }}
              onClick={() => onChange({ color })}
            />
          ))}
        </div>
      </div>

      <div className="steppers">
        {stepper(t('map.inspector.width'), note.width, 'x')}
        {stepper(t('map.inspector.height'), note.height, 'y')}
      </div>

      <label className="check">
        <input
          type="checkbox"
          checked={note.done}
          onChange={(event) => onChange({ done: event.target.checked })}
        />
        {t('map.note.done')}
      </label>

      {note.hidden && <p role="status">{t('map.note.hiddenStatus')}</p>}
      <button type="button" onClick={() => onChange({ hidden: !note.hidden })}>
        {t(note.hidden ? 'map.note.show' : 'map.note.hide')}
      </button>
      <button type="button" className="danger" onClick={onDelete}>
        {t('map.note.delete')}
      </button>
    </section>
  )
}

function NoteText({
  text,
  autoFocus,
  onCommit,
}: {
  text: string
  autoFocus: boolean
  onCommit: (text: string) => void
}) {
  const { t } = useTranslation()
  const [value, setValue] = useState(text)

  return (
    <label className="field">
      {t('map.note.text')}
      <textarea
        value={value}
        rows={5}
        maxLength={500}
        autoFocus={autoFocus}
        onChange={(event) => setValue(event.target.value)}
        onBlur={() => {
          if (value !== text) onCommit(value)
        }}
      />
    </label>
  )
}
