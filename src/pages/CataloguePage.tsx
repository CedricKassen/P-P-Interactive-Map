import { useTranslation } from 'react-i18next'
import { AddByNameForm } from '../components/AddByNameForm'
import { EditableName } from '../components/ui/EditableName'
import { Icon } from '../components/ui/Icon'
import { deleteCatalogueEntry } from '../db/catalogue'
import { CATALOGUE_KINDS, type CatalogueKind } from '../db/schemas/catalogueEntry'
import { useDatabase, useLiveRows } from '../hooks/useDatabase'
import { useDeleteWithUndo } from '../hooks/useDeleteWithUndo'
import { useToast } from '../state/toasts'

/** `/catalogue` — the global catalogue, one section per kind of entry. */
export function CataloguePage() {
  const { t } = useTranslation()

  return (
    <section aria-labelledby="catalogue-heading">
      <h2 id="catalogue-heading">{t('catalogue.heading')}</h2>
      <p className="hint">{t('catalogue.intro')}</p>
      <div className="panels">
        {CATALOGUE_KINDS.map((kind) => (
          <CatalogueSection key={kind} kind={kind} />
        ))}
      </div>
    </section>
  )
}

function CatalogueSection({ kind }: { kind: CatalogueKind }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const toast = useToast()
  const deleteWithUndo = useDeleteWithUndo()
  const entries = useLiveRows(
    (db) => db.catalogue.where('kind').equals(kind).sortBy('name'),
    [kind],
  )
  const headingId = `catalogue-${kind}-heading`

  async function remove(entry: { id: string; name: string }) {
    const { id, name } = entry
    const deleted = await deleteWithUndo(name, () => deleteCatalogueEntry(db, id))
    if (deleted) return
    // Refused: say what holds on to it. (Also reached if the delete failed, with nothing in use.)
    const count = await db.enemies.where('typeId').equals(id).count()
    if (count > 0) toast({ message: t('catalogue.inUse', { name, count }), key: 'in-use' })
  }

  return (
    <section aria-labelledby={headingId} className="panel">
      <h3 id={headingId}>{t(`catalogue.${kind}.heading`)}</h3>
      {entries.length === 0 ? (
        <p className="hint">{t(`catalogue.${kind}.empty`)}</p>
      ) : (
        <ul className="rows">
          {entries.map((entry) => (
            <li key={entry.id} className="row">
              <span className="row-name">
                <EditableName
                  name={entry.name}
                  onRename={(name) => db.catalogue.update(entry.id, { name })}
                >
                  <span>{entry.name}</span>
                </EditableName>
              </span>
              <button
                type="button"
                className="icon-button quiet"
                aria-label={t('common.delete', { name: entry.name })}
                title={t('common.delete', { name: entry.name })}
                onClick={() => void remove(entry)}
              >
                <Icon name="remove" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <AddByNameForm
        label={t(`catalogue.${kind}.new`)}
        submitLabel={t(`catalogue.${kind}.add`)}
        onAdd={(name) =>
          db.catalogue.add({
            id: crypto.randomUUID(),
            kind,
            name,
            createdAt: new Date().toISOString(),
          })
        }
      />
    </section>
  )
}
