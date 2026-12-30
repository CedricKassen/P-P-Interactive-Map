import { useAtomValue } from 'jotai'
import { useTranslation } from 'react-i18next'
import { Link, useParams, useSearchParams } from 'react-router'
import { EnemiesSection } from '../components/adventure/EnemiesSection'
import { ItemsSection } from '../components/adventure/ItemsSection'
import { MapsSection } from '../components/adventure/MapsSection'
import { PlayersSection } from '../components/adventure/PlayersSection'
import { SessionButton } from '../components/session/SessionButton'
import { EditableName } from '../components/ui/EditableName'
import { Icon } from '../components/ui/Icon'
import { renameAdventure } from '../db/adventures'
import { PHONE, useMediaQuery } from '../hooks/useMediaQuery'
import { useDatabase, useLiveRow, useLiveRows } from '../hooks/useDatabase'
import { paths } from '../paths'
import { sessionAtom } from '../state/session'
import { NotFoundPage } from './NotFoundPage'

/**
 * `/:adventureId` — one adventure, across the whole window like its maps: a bar
 * that leads back, and below it a lane each for what the adventure has. The
 * maps come first and get the room that is left: they are what one comes here
 * for once the adventure is set up.
 */
export function AdventurePage() {
  const { t } = useTranslation()
  const db = useDatabase()
  const { adventureId = '' } = useParams()
  const [search] = useSearchParams()
  const phone = useMediaQuery(PHONE)
  // A guest of a shared session has this adventure and no other: there is nowhere to go back to.
  const guest = useAtomValue(sessionAtom).role === 'guest'
  const { result: adventure, loading } = useLiveRow(
    (db) => db.adventures.get(adventureId),
    [adventureId],
  )

  // On a phone the maps have the screen, and everyone on them is a screen of their own.
  const view = !phone ? 'all' : search.get('view') === 'actors' ? 'actors' : 'maps'

  if (loading) return null
  if (!adventure) {
    return (
      <div className="page">
        <main>
          <NotFoundPage />
        </main>
      </div>
    )
  }

  return (
    <div className="hub" data-view={view}>
      <header className="map-bar">
        {view === 'actors' ? (
          <Link className="map-back" to={paths.adventure(adventureId)}>
            <Icon name="back" />
            <span>{t('maps.heading')}</span>
          </Link>
        ) : (
          !guest && (
            <Link className="map-back" to={paths.adventures()}>
              <Icon name="back" />
              <span>{t('adventures.heading')}</span>
            </Link>
          )
        )}
        <EditableName
          name={adventure.name}
          onRename={(name) => renameAdventure(db, adventureId, name)}
        >
          <h1 id="adventure-heading">{adventure.name}</h1>
        </EditableName>
        <span className="spacer" />
        <SessionButton />
        {view !== 'maps' && !guest && (
          <Link className="button" to={paths.catalogue()}>
            {t('catalogue.heading')}
          </Link>
        )}
      </header>
      {view !== 'maps' && <SetupSteps adventureId={adventureId} />}
      <main className="board" aria-labelledby="adventure-heading">
        {view !== 'actors' && <MapsSection adventureId={adventureId} gallery={view === 'maps'} />}
        {view !== 'maps' && (
          // Lanes of their own where there is room for all; else one column beside the maps.
          <div className="cast">
            <PlayersSection adventureId={adventureId} />
            <EnemiesSection adventureId={adventureId} />
            <ItemsSection adventureId={adventureId} />
          </div>
        )}
      </main>
    </div>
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
    { done: maps > 0, label: t('setup.map') },
    { done: players > 0, label: t('setup.players') },
    { done: enemies > 0, label: t('setup.enemies') },
  ]

  return (
    <section aria-labelledby="setup-heading" className="setup">
      <h2 id="setup-heading">{t('setup.heading')}</h2>
      <ol>
        {steps.map((step, index) => (
          <li key={step.label} data-done={step.done || undefined}>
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
