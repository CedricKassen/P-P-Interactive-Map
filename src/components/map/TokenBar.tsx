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
