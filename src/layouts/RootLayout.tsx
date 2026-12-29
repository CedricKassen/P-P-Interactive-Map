import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Link, NavLink, Outlet } from 'react-router'
import { DatabaseProvider } from '../components/DatabaseProvider'
import { LanguageSwitcher } from '../components/LanguageSwitcher'
import { PwaStatus } from '../components/PwaStatus'
import { paths } from '../paths'

/** The frame around every page: header, open database, service worker status. */
export function RootLayout() {
  const { t } = useTranslation()

  return (
    <main>
      <header>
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
      <Suspense fallback={<p>{t('app.openingDatabase')}</p>}>
        <DatabaseProvider>
          <Outlet />
        </DatabaseProvider>
      </Suspense>
      <PwaStatus />
    </main>
  )
}
