import { useTranslation } from 'react-i18next'
import { Icon } from '../ui/Icon'

type ZoomControlsProps = {
  /** The zoom that is shown, 1 being 100%. */
  scale: number
  onZoom: (factor: number) => void
  onFit: () => void
}

const BUTTON_ZOOM_FACTOR = 1.25

export function ZoomControls({ scale, onZoom, onFit }: ZoomControlsProps) {
  const { t } = useTranslation()

  return (
    <div className="map-zoom" role="group" aria-label={t('map.zoom')}>
      <button
        type="button"
        className="icon-button zoom-step"
        aria-label={t('map.zoomOut')}
        onClick={() => onZoom(1 / BUTTON_ZOOM_FACTOR)}
      >
        <Icon name="minus" />
      </button>
      <output>{Math.round(scale * 100)}%</output>
      <button
        type="button"
        className="icon-button zoom-step"
        aria-label={t('map.zoomIn')}
        onClick={() => onZoom(BUTTON_ZOOM_FACTOR)}
      >
        <Icon name="plus" />
      </button>
      <button type="button" aria-label={t('map.fitLabel')} onClick={onFit}>
        {t('map.fit')}
      </button>
    </div>
  )
}
