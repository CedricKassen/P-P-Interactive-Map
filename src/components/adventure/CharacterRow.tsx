import type { ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import type { MapRef } from '../../hooks/useMapsByCharacter'
import { EditableName } from '../ui/EditableName'
import { Icon } from '../ui/Icon'
import { PlacedOnMaps } from './PlacedOnMaps'

type CharacterRowProps = {
  adventureId: string
  character: { id: string; name: string; color: string }
  /** Slain or picked up: the name is struck through. */
  done?: boolean
  /** The maps it stands on. */
  maps: MapRef[] | undefined
  onRename: (name: string) => unknown
  onRecolor: (color: string) => unknown
  onDelete: () => unknown
  /** Goes before the colour: a handle to drag the row by. */
  before?: ReactNode
  /** Goes after the name: what kind of enemy it is. */
  detail?: ReactNode
  /** Goes before the delete button: more that can be done with it. */
  actions?: ReactNode
  /** Goes under all of that, across the row: what else it has. */
  children?: ReactNode
}

/**
 * A player or an enemy in the list of its adventure. Its name and colour are
 * changed right here; deleting does not ask, it can be undone.
 */
export function CharacterRow({
  adventureId,
  character,
  done,
  maps,
  onRename,
  onRecolor,
  onDelete,
  before,
  detail,
  actions,
  children,
}: CharacterRowProps) {
  const { t } = useTranslation()
  const { name, color } = character

  return (
    <li className="row" data-done={done || undefined}>
      {before}
      <input
        type="color"
        className="row-color"
        aria-label={t('common.colorOf', { name })}
        title={t('common.colorOf', { name })}
        value={color}
        onChange={(event) => void onRecolor(event.target.value)}
      />
      <span className="row-name">
        <EditableName name={name} onRename={onRename}>
          <span className="row-title">{name}</span>
        </EditableName>
        {detail}
        <PlacedOnMaps adventureId={adventureId} maps={maps} />
      </span>
      {actions}
      <button
        type="button"
        className="icon-button quiet"
        aria-label={t('common.delete', { name })}
        title={t('common.delete', { name })}
        onClick={() => void onDelete()}
      >
        <Icon name="remove" />
      </button>
      {children}
    </li>
  )
}
