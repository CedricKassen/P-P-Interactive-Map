import { useTranslation } from 'react-i18next'
import { Icon } from '../ui/Icon'
import type { MapToken } from './drawMap'

type TokenBarProps = {
  token: MapToken
  /** The floor that is shown, which need not be the token's. */
  floor: number
  onChangeFloor: (by: number) => void
  onShowFloor: (floor: number) => void
  onRemove: () => void
  onDeselect: () => void
  /**
   * For an item: whether the global catalogue has one by its name, and what
   * adds it if not, so that copies of it can be placed on other maps.
   */
  catalogue?: { has: boolean; onAdd: () => void }
  /** For an enemy or an item: what marks it as slain or picked up, and whether it is. */
  flag?: { label: string; set: boolean; onToggle: () => void }
}

/**
 * What can be done with the selected token besides dragging it: every one of
 * these is a single tap, so nothing at the table needs a drag to a far corner.
 */
export function TokenBar({
  token,
  floor,
  onChangeFloor,
  onShowFloor,
  onRemove,
  onDeselect,
  catalogue,
  flag,
}: TokenBarProps) {
  const { t } = useTranslation()

  return (
    <div className="token-bar" role="toolbar" aria-label={token.name}>
      <span className="token-bar-name">
        <span
          className="swatch"
          data-kind={token.kind}
          style={{ backgroundColor: token.color }}
          aria-hidden="true"
        />
        <strong>{token.name}</strong>
      </span>
      {flag && (
        <button type="button" aria-pressed={flag.set} onClick={flag.onToggle}>
          {flag.set && <Icon name="check" size={16} />}
          {flag.label}
        </button>
      )}
      {token.floor !== floor && (
        <button type="button" onClick={() => onShowFloor(token.floor)}>
          {t('map.token.showFloor', { number: token.floor })}
        </button>
      )}
      <button type="button" onClick={() => onChangeFloor(1)}>
        <Icon name="up" size={16} />
        {t('map.token.toFloor', { number: token.floor + 1 })}
      </button>
      <button type="button" onClick={() => onChangeFloor(-1)}>
        <Icon name="down" size={16} />
        {t('map.token.toFloor', { number: token.floor - 1 })}
      </button>
      {catalogue &&
        (catalogue.has ? (
          <small>{t('map.token.inCatalogue')}</small>
        ) : (
          <button type="button" onClick={catalogue.onAdd}>
            <Icon name="plus" size={16} />
            {t('map.token.addToCatalogue')}
          </button>
        ))}
      <button type="button" className="danger" onClick={onRemove}>
        {t('map.token.remove')}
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
