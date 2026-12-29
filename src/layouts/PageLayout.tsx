import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { paths } from '../paths'

/** The frame around every page but the map: the header and a column for the content. */
export function PageLayout() {
  const { t } = useTranslation()

  return (
    <div className="page">
      <header className="page-header">
        <h1>
          <Link to={paths.adventures()}>{t('app.title')}</Link>
        </h1>
        <nav aria-label={t('nav.label')}>
          <NavLink to={paths.adventures()} end>
            {t('adventures.heading')}
          </NavLink>{' '}
          <NavLink to={paths.catalogue()}>{t('catalogue.heading')}</NavLink>
        </nav>
        <LanguageSwitcher />
      </header>
      <main>
        <Outlet />
      </main>
    </div>
  )
}
