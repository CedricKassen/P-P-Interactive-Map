import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { useRxDatabase, useRxDocument } from 'rxdb/plugins/react'
import { Breadcrumbs } from '../components/Breadcrumbs'
import type { AppCollections } from '../db/database'
import { paths } from '../paths'
import { NotFoundPage } from './NotFoundPage'

/** `/:adventureId/:mapId` — a single map. */
export function MapPage() {
  const { t } = useTranslation()
  const { adventureId = '', mapId = '' } = useParams()
  const db = useRxDatabase<AppCollections>()
  const adventure = useRxDocument(db.adventures, adventureId)
  const map = useRxDocument(db.maps, mapId)

  if (adventure.loading || map.loading) return null
  // A map reached through another adventure's URL does not exist at that URL.
  if (!adventure.result || !map.result || map.result.adventureId !== adventureId) {
    return <NotFoundPage />
  }

  return (
    <section aria-labelledby="map-heading">
      <Breadcrumbs
        items={[
          { label: t('adventures.heading'), to: paths.adventures() },
          { label: adventure.result.name, to: paths.adventure(adventureId) },
        ]}
      />
      <h2 id="map-heading">{map.result.name}</h2>
      <p>{t('maps.placeholder')}</p>
    </section>
  )
}
