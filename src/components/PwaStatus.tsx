import { useRegisterSW } from 'virtual:pwa-register/react'

/** Registers the service worker and tells the user about offline/update state. */
export function PwaStatus() {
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
          <span>A new version is available.</span>
          <button type="button" onClick={() => void updateServiceWorker()}>
            Reload
          </button>
        </>
      ) : (
        <span>Ready to work offline.</span>
      )}
      <button
        type="button"
        onClick={() => {
          setOfflineReady(false)
          setNeedRefresh(false)
        }}
      >
        Dismiss
      </button>
    </div>
  )
}
