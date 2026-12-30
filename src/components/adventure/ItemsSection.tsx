import { useTranslation } from 'react-i18next'
import { deleteItem } from '../../db/items'
import { useDatabase, useLiveRows } from '../../hooks/useDatabase'
import { useDeleteWithUndo } from '../../hooks/useDeleteWithUndo'
import { useMapsByCharacter } from '../../hooks/useMapsByCharacter'
import { CharacterRow } from './CharacterRow'
import { DoneToggle } from './DoneToggle'

/**
 * The items of an adventure, each with the map it lies on. Unlike players and
 * enemies they are not added here: an item comes into being where it is put
 * down, on a map. Here it is renamed, recoloured, found and deleted.
 */
export function ItemsSection({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const deleteWithUndo = useDeleteWithUndo()
  const items = useLiveRows(
    (db) => db.items.where('adventureId').equals(adventureId).sortBy('name'),
    [adventureId],
  )
  const mapsByCharacter = useMapsByCharacter(adventureId)

  return (
    <section aria-labelledby="items-heading">
      <h3 id="items-heading">{t('items.heading')}</h3>
      {items.length === 0 ? (
        <p className="hint">{t('items.empty')}</p>
      ) : (
        <ul className="rows">
          {items.map((item) => (
            <CharacterRow
              key={item.id}
              adventureId={adventureId}
              character={item}
              done={item.pickedUp}
              actions={
                <DoneToggle
                  label={t('items.pickedUp')}
                  fullLabel={t('items.pickedUpNamed', { name: item.name })}
                  checked={!!item.pickedUp}
                  onChange={(pickedUp) => db.items.update(item.id, { pickedUp })}
                />
              }
              maps={mapsByCharacter.get(item.id)}
              onRename={(name) => db.items.update(item.id, { name })}
              onRecolor={(color) => db.items.update(item.id, { color })}
              onDelete={() => deleteWithUndo(item.name, () => deleteItem(db, item.id))}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
