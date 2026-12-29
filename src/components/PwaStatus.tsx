import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { useRegisterSW } from 'virtual:pwa-register/react'
import { useToast } from '../state/toasts'

/** Registers the service worker and tells the user about offline/update state. */
export function PwaStatus() {
  const { t } = useTranslation()
  const toast = useToast()
  const {
    offlineReady: [offlineReady],
    needRefresh: [needRefresh],
    updateServiceWorker,
  } = useRegisterSW()

  // Said once and gone by itself: nothing needs doing about it.
  useEffect(() => {
    if (offlineReady) toast({ message: t('pwa.offlineReady'), key: 'pwa' })
  }, [offlineReady, t, toast])

  // Stays until answered: the new version only arrives with a reload.
  useEffect(() => {
    if (!needRefresh) return
    toast({
      message: t('pwa.updateAvailable'),
      key: 'pwa',
      sticky: true,
      action: { label: t('pwa.reload'), run: () => void updateServiceWorker() },
    })
  }, [needRefresh, t, toast, updateServiceWorker])

  return null
}
