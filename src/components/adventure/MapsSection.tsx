import { useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { MangoQuery } from 'rxdb'
import { useLiveRxQuery, useRxDatabase } from 'rxdb/plugins/react'
import type { AppCollections } from '../../db/database'
import type { MapDocType } from '../../db/schemas/map'
import { paths } from '../../paths'
import { AddByNameForm } from '../AddByNameForm'

export function MapsSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useRxDatabase<AppCollections>()
  const mapsQuery = useMemo<MangoQuery<MapDocType>>(
    () => ({ selector: { adventureId }, sort: [{ name: 'asc' }] }),
    [adventureId],
  )
  const { results: maps } = useLiveRxQuery<MapDocType>({ collection: 'maps', query: mapsQuery })

  return (
    <section aria-labelledby="maps-heading">
      <h3 id="maps-heading">{t('maps.heading')}</h3>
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
