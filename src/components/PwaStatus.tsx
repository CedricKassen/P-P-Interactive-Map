import { useTranslation } from 'react-i18next'
import { useRegisterSW } from 'virtual:pwa-register/react'

/** Registers the service worker and tells the user about offline/update state. */
export function PwaStatus() {
  const { t } = useTranslation()
  const {
    offlineReady: [offlineReady, setOfflineReady],
    needRefresh: [needRefresh, setNeedRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  if (!offlineReady && !needRefresh) return null

  return (
    <div className="pwa-status" role="status">
      {needRefresh ? (
        <>
          <span>{t('pwa.updateAvailable')}</span>
          <button type="button" onClick={() => void updateServiceWorker()}>
            {t('pwa.reload')}
          </button>
        </>
      ) : (
        <span>{t('pwa.offlineReady')}</span>
      )}
      <button
        type="button"
        onClick={() => {
          setOfflineReady(false)
          setNeedRefresh(false)
        }}
      >
        {t('pwa.dismiss')}
      </button>
    </div>
  )
}
