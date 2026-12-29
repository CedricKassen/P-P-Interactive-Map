import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router'
import { useLiveRow } from '../hooks/useDatabase'
import { EnemiesSection } from '../components/adventure/EnemiesSection'
import { MapsSection } from '../components/adventure/MapsSection'
import { PlayersSection } from '../components/adventure/PlayersSection'
import { Breadcrumbs } from '../components/Breadcrumbs'
import { paths } from '../paths'
import { NotFoundPage } from './NotFoundPage'

/** `/:adventureId` — one adventure with its maps, players and enemies. */
export function AdventurePage() {
  const { t } = useTranslation()
  const { adventureId = '' } = useParams()
  const { result: adventure, loading } = useLiveRow(
    (db) => db.adventures.get(adventureId),
    [adventureId],
  )

  if (loading) return null
  if (!adventure) return <NotFoundPage />

  return (
    <section aria-labelledby="adventure-heading">
      <Breadcrumbs items={[{ label: t('adventures.heading'), to: paths.adventures() }]} />
      <h2 id="adventure-heading">{adventure.name}</h2>
      <MapsSection adventureId={adventureId} />
      <PlayersSection adventureId={adventureId} />
      <EnemiesSection adventureId={adventureId} />
    </section>
  )
}
