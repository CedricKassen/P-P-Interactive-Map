import { atom, useSetAtom } from 'jotai'
import { useCallback } from 'react'

export type Toast = {
  id: number
  message: string
  /** One thing that can be done about the message, typically undoing what it reports. */
  action?: { label: string; run: () => void }
  /** A new toast replaces an earlier one with the same key instead of joining it. */
  key?: string
  /** Stays until dismissed. Otherwise it leaves by itself after a few seconds. */
  sticky?: boolean
}

/** Short messages that confirm what just happened. Shown by `Toaster`, newest last. */
export const toastsAtom = atom<Toast[]>([])

const MAX_SHOWN = 3
let nextId = 1

/** @returns a function that shows a toast. */
export function useToast() {
  const setToasts = useSetAtom(toastsAtom)
  return useCallback(
    (toast: Omit<Toast, 'id'>) => {
      const id = nextId++
      setToasts((toasts) =>
        [
          ...toasts.filter((other) => !toast.key || other.key !== toast.key),
          { ...toast, id },
        ].slice(-MAX_SHOWN),
      )
    },
    [setToasts],
  )
}
