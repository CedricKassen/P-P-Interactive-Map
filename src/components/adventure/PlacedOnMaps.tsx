import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { MapRef } from '../../hooks/useMapsByCharacter'
import { paths } from '../../paths'

type PlacedOnMapsProps = {
  adventureId: string
  /** The maps a player or enemy is placed on; nothing is shown for none. */
  maps: MapRef[] | undefined
}

export function PlacedOnMaps({ adventureId, maps }: PlacedOnMapsProps) {
  const { t } = useTranslation()

  if (!maps?.length) return null

  return (
    <ul className="placed-on-maps" aria-label={t('map.placedOn')}>
      {maps.map((map) => (
        <li key={map.id}>
          <Link to={paths.map(adventureId, map.id)}>{map.name}</Link>
        </li>
      ))}
    </ul>
  )
}
