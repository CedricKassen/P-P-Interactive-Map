import { useSyncExternalStore } from 'react'

/** A screen too small to prepare an adventure on: a phone, held either way. */
export const PHONE = '(max-width: 40rem), (max-height: 30rem) and (max-width: 60rem)'

/** Whether a media query matches, kept up to date. Never, where there is no layout to ask. */
export function useMediaQuery(query: string): boolean {
  return useSyncExternalStore(
    (notify) => {
      const list = window.matchMedia?.(query)
      list?.addEventListener('change', notify)
      return () => list?.removeEventListener('change', notify)
    },
    () => window.matchMedia?.(query).matches ?? false,
  )
}
