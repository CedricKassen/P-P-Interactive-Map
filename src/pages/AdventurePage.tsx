import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, useParams } from 'react-router'
import type { MangoQuery } from 'rxdb'
import { useLiveRxQuery, useRxDatabase, useRxDocument } from 'rxdb/plugins/react'
import { AddByNameForm } from '../components/AddByNameForm'
import { Breadcrumbs } from '../components/Breadcrumbs'
import type { AppCollections } from '../db/database'
import type { MapDocType } from '../db/schemas/map'
import { paths } from '../paths'
import { NotFoundPage } from './NotFoundPage'

/** `/:adventureId` — one adventure and its maps. */
export function AdventurePage() {
  const { t } = useTranslation()
  const { adventureId = '' } = useParams()
  const db = useRxDatabase<AppCollections>()
  const { result: adventure, loading } = useRxDocument(db.adventures, adventureId)
  const mapsQuery = useMemo<MangoQuery<MapDocType>>(
    () => ({ selector: { adventureId }, sort: [{ name: 'asc' }] }),
    [adventureId],
  )
  const { results: maps } = useLiveRxQuery<MapDocType>({ collection: 'maps', query: mapsQuery })

  if (loading) return null
  if (!adventure) return <NotFoundPage />

  return (
    <section aria-labelledby="adventure-heading">
      <Breadcrumbs items={[{ label: t('adventures.heading'), to: paths.adventures() }]} />
      <h2 id="adventure-heading">{adventure.name}</h2>

      <h3>{t('maps.heading')}</h3>
      <AddByNameForm
        label={t('maps.new')}
        submitLabel={t('maps.add')}
        onAdd={(name) =>
          db.maps.insert({
            id: crypto.randomUUID(),
            adventureId,
            name,
            createdAt: new Date().toISOString(),
          })
        }
      />

      {maps.length === 0 ? (
        <p>{t('maps.empty')}</p>
      ) : (
        <ul>
          {maps.map((map) => (
            <li key={map.id}>
              <Link to={paths.map(adventureId, map.id)}>{map.name}</Link>
              <button
                type="button"
                aria-label={t('common.delete', { name: map.name })}
                onClick={() => void map.remove()}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  )
}
