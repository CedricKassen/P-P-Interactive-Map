import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { Icon } from './Icon'

type EditableNameProps = {
  name: string
  /** The name as it is shown while it is not being edited: text, a link, a heading. */
  children: ReactNode
  /** Blank names are not passed on, unless `allowBlank`. */
  onRename: (name: string) => unknown
  /** A blank name is a valid answer (it means "no name"). */
  allowBlank?: boolean
  /** What the field starts with, if not the name: for names that are shown but not stored. */
  initial?: string
  /** Set to edit from outside, e.g. from a menu; the pencil button is then left out. */
  editing?: boolean
  onEditingChange?: (editing: boolean) => void
}

/**
 * A name that can be changed where it stands. The pencil turns it into a
 * field; Enter or leaving the field keeps the new name, Escape the old one.
 */
export function EditableName({
  name,
  children,
  onRename,
  allowBlank,
  initial,
  editing: controlled,
  onEditingChange,
}: EditableNameProps) {
  const { t } = useTranslation()
  const [own, setOwn] = useState(false)
  const editing = controlled ?? own
  const setEditing = (next: boolean) => {
    setOwn(next)
    onEditingChange?.(next)
  }

  if (!editing) {
    return (
      <>
        {children}
        {controlled === undefined && (
          <button
            type="button"
            className="icon-button quiet"
            aria-label={t('common.rename', { name })}
            title={t('common.rename', { name })}
            onClick={() => setEditing(true)}
          >
            <Icon name="edit" size={16} />
          </button>
        )}
      </>
    )
  }

  const commit = (value: string) => {
    const next = value.trim()
    if ((next || allowBlank) && next !== (initial ?? name)) void onRename(next)
    setEditing(false)
  }

  return (
    <input
      className="name-field"
      aria-label={t('common.nameOf', { name })}
      defaultValue={initial ?? name}
      autoFocus
      onFocus={(event) => event.currentTarget.select()}
      onBlur={(event) => commit(event.currentTarget.value)}
      onKeyDown={(event) => {
        if (event.key === 'Enter') {
          event.preventDefault()
          commit(event.currentTarget.value)
        } else if (event.key === 'Escape') {
          event.stopPropagation()
          setEditing(false)
        }
      }}
    />
  )
}
