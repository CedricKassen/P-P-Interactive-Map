import { Suspense } from 'react'
import { useTranslation } from 'react-i18next'
import { Outlet } from 'react-router'
import { DatabaseProvider } from '../components/DatabaseProvider'
import { PwaStatus } from '../components/PwaStatus'
import { Toaster } from '../components/Toaster'

/** What every screen needs: the open database, messages, service worker status. */
export function RootLayout() {
  const { t } = useTranslation()

  return (
    <>
      <Suspense fallback={<p className="page">{t('app.openingDatabase')}</p>}>
        <DatabaseProvider>
          <Outlet />
        </DatabaseProvider>
      </Suspense>
      <Toaster />
      <PwaStatus />
    </>
  )
}
