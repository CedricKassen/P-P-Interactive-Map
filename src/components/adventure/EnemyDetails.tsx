import { useId, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { addEnemyDrop, removeEnemyDrop } from '../../db/enemies'
import { ENEMY_STATS, type EnemyDocType, type EnemyStat } from '../../db/schemas/enemy'
import { useDatabase } from '../../hooks/useDatabase'
import { Icon } from '../ui/Icon'
import { NumberField } from '../ui/CommitField'

type EnemyDetailsProps = {
  enemy: EnemyDocType
  /** The items of the catalogue, offered while typing what the enemy drops. */
  catalogueItems: { id: string; name: string }[]
}

/** What is done with the list of what an enemy drops: changed, only read, or left out. */
export type DropsMode = 'edit' | 'show' | 'hide'

/**
 * The values of an enemy and what it drops when it is killed, folded away
 * under its row: closed, it says what is set in one line.
 */
export function EnemyDetails({ enemy, catalogueItems }: EnemyDetailsProps) {
  const { t } = useTranslation()
  const { name } = enemy
  const drops = enemy.drops ?? []

  const set = ENEMY_STATS.filter((stat) => enemy[stat] !== undefined).map(
    (stat) => `${t(`enemies.stats.${stat}.short`)} ${enemy[stat]}`,
  )
  if (drops.length > 0) set.push(t('enemies.drops.summary', { count: drops.length }))

  return (
    <details className="row-details">
      <summary>
        {set.length > 0 ? (
          <>
            <span className="visually-hidden">{t('enemies.details', { name })}: </span>
            {set.join(' · ')}
          </>
        ) : (
          <>
            <span aria-hidden="true">{t('enemies.noDetails')}</span>
            <span className="visually-hidden">{t('enemies.details', { name })}</span>
          </>
        )}
      </summary>
      <EnemyFields enemy={enemy} catalogueItems={catalogueItems} />
    </details>
  )
}

/** The values of an enemy and what it drops: under its row on the adventure page, and beside a map. */
export function EnemyFields({
  enemy,
  catalogueItems,
  drops: mode = 'edit',
}: EnemyDetailsProps & { drops?: DropsMode }) {
  const { t } = useTranslation()
  const db = useDatabase()
  const { name } = enemy
  const drops = enemy.drops ?? []

  return (
    <>
      <div className="fields">
        {ENEMY_STATS.map((stat) => (
          <NumberField
            key={stat}
            label={t(`enemies.stats.${stat}.label`)}
            fullLabel={t('common.fieldOf', { field: t(`enemies.stats.${stat}.label`), name })}
            value={enemy[stat]}
            onCommit={(value) => {
              // Setting a property to undefined deletes it.
              const changes: Partial<Pick<EnemyDocType, EnemyStat>> = { [stat]: value }
              return db.enemies.update(enemy.id, changes)
            }}
          />
        ))}
      </div>
      {mode !== 'hide' && (
        <div role="group" aria-label={t('enemies.drops.of', { name })} className="drops">
          <h5>{t('enemies.drops.heading')}</h5>
          {drops.length === 0 ? (
            <p className="form-hint">{t('enemies.drops.empty')}</p>
          ) : (
            <ul>
              {drops.map((drop) => (
                <li key={drop.id} data-plain={mode === 'show' || undefined}>
                  <span>{drop.name}</span>
                  {mode === 'edit' && (
                    <button
                      type="button"
                      className="icon-button quiet"
                      aria-label={t('enemies.drops.remove', { item: drop.name })}
                      title={t('enemies.drops.remove', { item: drop.name })}
                      onClick={() => void removeEnemyDrop(db, enemy.id, drop.id)}
                    >
                      <Icon name="close" size={16} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
          )}
          {mode === 'edit' && (
            <AddDrop
              catalogueItems={catalogueItems}
              onAdd={(item) => addEnemyDrop(db, enemy.id, item)}
            />
          )}
        </div>
      )}
    </>
  )
}

type AddDropProps = Pick<EnemyDetailsProps, 'catalogueItems'> & {
  onAdd: (name: string) => Promise<unknown>
}

/** An item by name: one of the catalogue, which is suggested while typing, or a new one. */
function AddDrop({ catalogueItems, onAdd }: AddDropProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const listId = useId()

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!name.trim()) return
    await onAdd(name)
    setName('')
  }

  return (
    <form onSubmit={handleSubmit}>
      <input
        aria-label={t('enemies.drops.new')}
        placeholder={t('enemies.drops.placeholder')}
        value={name}
        list={listId}
        maxLength={80}
        onChange={(event) => setName(event.target.value)}
      />
      <datalist id={listId}>
        {catalogueItems.map((item) => (
          <option key={item.id} value={item.name} />
        ))}
      </datalist>
      <button type="submit">{t('enemies.drops.add')}</button>
    </form>
  )
}
