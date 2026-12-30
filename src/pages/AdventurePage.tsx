import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { EnemiesSection } from '../components/adventure/EnemiesSection'
import { ItemsSection } from '../components/adventure/ItemsSection'
import { MapsSection } from '../components/adventure/MapsSection'
import { PlayersSection } from '../components/adventure/PlayersSection'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { EditableName } from '../components/ui/EditableName'
import { Icon } from '../components/ui/Icon'
import { renameAdventure } from '../db/adventures'
import { useDatabase, useLiveRow, useLiveRows } from '../hooks/useDatabase'
import { paths } from '../paths'
import { NotFoundPage } from './NotFoundPage'

/**
 * `/:adventureId` — one adventure. Its maps come first: they are what one comes
 * here for once the adventure is set up. Players and enemies follow, side by
 * side where there is room, with the items that lie on its maps under the players.
 */
export function AdventurePage() {
  const { t } = useTranslation()
  const db = useDatabase()
  const { adventureId = '' } = useParams()
  const { result: adventure, loading } = useLiveRow(
    (db) => db.adventures.get(adventureId),
    [adventureId],
  )

  if (loading) return null
  if (!adventure) return <NotFoundPage />

  return (
    <section aria-labelledby="adventure-heading" className="hub">
      <Breadcrumbs items={[{ label: t('adventures.heading'), to: paths.adventures() }]} />
      <div className="hub-title">
        <EditableName
          name={adventure.name}
          onRename={(name) => renameAdventure(db, adventureId, name)}
        >
          <h2 id="adventure-heading">{adventure.name}</h2>
        </EditableName>
      </div>
      <SetupSteps adventureId={adventureId} />
      <MapsSection adventureId={adventureId} />
      <div className="cast">
        {/* Two columns that each stack their own lists, so a long one leaves no gap beside it. */}
        <div>
          <PlayersSection adventureId={adventureId} />
          <ItemsSection adventureId={adventureId} />
        </div>
        <div>
          <EnemiesSection adventureId={adventureId} />
        </div>
      </div>
    </section>
  )
}

/** What a new adventure still needs before a session, until it has all of it. */
function SetupSteps({ adventureId }: { adventureId: string }) {
  const { t } = useTranslation()
  const counts = useLiveRows(
    (db) =>
      Promise.all(
        [db.maps, db.players, db.enemies].map((table) =>
          table.where('adventureId').equals(adventureId).count(),
        ),
      ),
    [adventureId],
  )
  const [maps = 0, players = 0, enemies = 0] = counts
  if (counts.length === 0 || (maps > 0 && players > 0 && enemies > 0)) return null

  const steps = [
    { done: maps > 0, label: t('setup.map'), href: '#maps-heading' },
    { done: players > 0, label: t('setup.players'), href: '#players-heading' },
    { done: enemies > 0, label: t('setup.enemies'), href: '#enemies-heading' },
  ]

  return (
    <section aria-labelledby="setup-heading" className="setup">
      <h3 id="setup-heading">{t('setup.heading')}</h3>
      <ol>
        {steps.map((step, index) => (
          <li key={step.href} data-done={step.done || undefined}>
            <span className="setup-mark" aria-hidden="true">
              {step.done ? <Icon name="check" size={16} /> : index + 1}
            </span>
            <span>
              {step.label}
              <span className="visually-hidden">
                {' '}
                ({step.done ? t('setup.done') : t('setup.open')})
              </span>
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
