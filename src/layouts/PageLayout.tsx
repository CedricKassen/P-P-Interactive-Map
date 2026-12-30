import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router'
import { SessionButton } from '../components/session/SessionButton'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { paths } from '../paths'

/**
 * The frame around the pages above an adventure: the same bar as on every
 * other screen, here with the way to each of them, and the page below it
 * across the whole window.
 */
export function PageLayout() {
  const { t } = useTranslation()

  return (
    <div className="page-screen">
      <header className="map-bar app-bar">
        <h1>
          <Link to={paths.adventures()}>{t('app.title')}</Link>
        </h1>
        <nav aria-label={t('nav.label')} className="bar-tabs">
          <NavLink to={paths.adventures()} end>
            {t('adventures.heading')}
          </NavLink>
          <NavLink to={paths.catalogue()}>{t('catalogue.heading')}</NavLink>
        </nav>
        <span className="spacer" />
        <SessionButton />
        <LanguageSwitcher />
      </header>
      <main className="page">
        <Outlet />
      </main>
    </div>
  )
}
