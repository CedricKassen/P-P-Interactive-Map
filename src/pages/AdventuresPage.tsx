import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { useLiveRxQuery, useRxDatabase } from 'rxdb/plugins/react'
import { AddByNameForm } from '../components/AddByNameForm'
import { deleteAdventure } from '../db/adventures'
import type { AppCollections } from '../db/database'
import type { AdventureDocType } from '../db/schemas/adventure'
import { paths } from '../paths'

const allAdventuresByName = { selector: {}, sort: [{ name: 'asc' as const }] }

/** `/` — all adventures. */
export function AdventuresPage() {
  const { t } = useTranslation()
  const db = useRxDatabase<AppCollections>()
  const { results: adventures } = useLiveRxQuery<AdventureDocType>({
    collection: 'adventures',
    query: allAdventuresByName,
  })

  return (
    <section aria-labelledby="adventures-heading">
      <h2 id="adventures-heading">{t('adventures.heading')}</h2>
      <AddByNameForm
        label={t('adventures.new')}
        submitLabel={t('adventures.add')}
        onAdd={(name) =>
          db.adventures.insert({
            id: crypto.randomUUID(),
            name,
            createdAt: new Date().toISOString(),
          })
        }
      />

      {adventures.length === 0 ? (
        <p>{t('adventures.empty')}</p>
      ) : (
        <ul>
          {adventures.map((adventure) => (
            <li key={adventure.id}>
              <Link to={paths.adventure(adventure.id)}>{adventure.name}</Link>
              <button
                type="button"
                aria-label={t('common.delete', { name: adventure.name })}
                onClick={() => void deleteAdventure(db, adventure.id)}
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
