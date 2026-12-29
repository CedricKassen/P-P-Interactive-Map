import { useEffect } from 'react'

export const wakeLockSupported = typeof navigator !== 'undefined' && 'wakeLock' in navigator

/**
 * Keeps the screen from dimming and locking while `active`, where the browser
 * can do that. The browser drops the lock whenever the page is hidden, so it
 * is asked for again each time the page comes back.
 */
export function useWakeLock(active: boolean): void {
  useEffect(() => {
    if (!active || !wakeLockSupported) return
    let lock: WakeLockSentinel | null = null
    let stopped = false

    const request = async () => {
      if (document.visibilityState !== 'visible') return
      try {
        const granted = await navigator.wakeLock.request('screen')
        if (stopped) void granted.release()
        else lock = granted
      } catch {
        // Refused, for instance on low battery. The screen then behaves as usual.
      }
    }
    void request()
    document.addEventListener('visibilitychange', request)
    return () => {
      stopped = true
      document.removeEventListener('visibilitychange', request)
      void lock?.release()
    }
  }, [active])
}
