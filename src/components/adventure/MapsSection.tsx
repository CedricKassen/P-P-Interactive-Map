import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { deleteMap } from '../../db/maps'
import { paths } from '../../paths'
import { AddByNameForm } from '../AddByNameForm'

export function MapsSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const maps = useLiveRows(
    (db) => db.maps.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )

  return (
    <section aria-labelledby="maps-heading">
      <h3 id="maps-heading">{t('maps.heading')}</h3>
      <AddByNameForm
        label={t('maps.new')}
        submitLabel={t('maps.add')}
        onAdd={(name) =>
          db.maps.add({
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
                onClick={() => void deleteMap(db, map.id)}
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
