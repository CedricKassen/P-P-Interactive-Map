import { useMemo, useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { MangoQuery } from 'rxdb'
import { useLiveRxQuery, useRxDatabase } from 'rxdb/plugins/react'
import { AddByNameForm } from '../components/AddByNameForm'
import { deleteCatalogueEntry } from '../db/catalogue'
import type { AppCollections } from '../db/database'
import {
  CATALOGUE_KINDS,
  type CatalogueEntryDocType,
  type CatalogueKind,
} from '../db/schemas/catalogueEntry'

/** `/catalogue` — the global catalogue, one section per kind of entry. */
export function CataloguePage() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="catalogue-heading">
      <h2 id="catalogue-heading">{t('catalogue.heading')}</h2>
      {CATALOGUE_KINDS.map((kind) => (
        <CatalogueSection key={kind} kind={kind} />
      ))}
    </section>
  )
}

function CatalogueSection({ kind }: { kind: CatalogueKind }) {
  const { t } = useTranslation()
  const db = useRxDatabase<AppCollections>()
  const query = useMemo<MangoQuery<CatalogueEntryDocType>>(
    () => ({ selector: { kind }, sort: [{ name: 'asc' }] }),
    [kind],
  )
  const { results: entries } = useLiveRxQuery<CatalogueEntryDocType>({
    collection: 'catalogue',
    query,
  })
  /** Name of the entry whose deletion was just refused because it is in use. */
  const [inUse, setInUse] = useState<string | null>(null)
  const headingId = `catalogue-${kind}-heading`

  return (
    <section aria-labelledby={headingId}>
      <h3 id={headingId}>{t(`catalogue.${kind}.heading`)}</h3>
      <AddByNameForm
        label={t(`catalogue.${kind}.new`)}
        submitLabel={t(`catalogue.${kind}.add`)}
        onAdd={(name) =>
          db.catalogue.insert({
            id: crypto.randomUUID(),
            kind,
            name,
            createdAt: new Date().toISOString(),
          })
        }
      />

      {inUse && <p role="alert">{t('catalogue.inUse', { name: inUse })}</p>}

      {entries.length === 0 ? (
        <p>{t(`catalogue.${kind}.empty`)}</p>
      ) : (
        <ul>
          {entries.map((entry) => (
            <li key={entry.id}>
              <span>{entry.name}</span>
              <button
                type="button"
                aria-label={t('common.delete', { name: entry.name })}
                onClick={async () => {
                  const deleted = await deleteCatalogueEntry(db, entry.id)
                  setInUse(deleted ? null : entry.name)
                }}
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
