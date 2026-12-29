import { useCallback, useState } from 'react'

/**
 * A setting of this device, not of the data: kept in `localStorage` rather
 * than in the database, like the chosen language. Falls back to `initial` when
 * nothing usable is stored or storage is not available.
 */
export function useLocalSetting<T>(key: string, initial: T): [T, (value: T) => void] {
  const [value, setValue] = useState<T>(() => readSetting(key) ?? initial)
  const set = useCallback(
    (next: T) => {
      setValue(next)
      writeSetting(key, next)
    },
    [key],
  )
  return [value, set]
}

export function readSetting<T>(key: string): T | null {
  try {
    const stored = localStorage.getItem(key)
    return stored === null ? null : (JSON.parse(stored) as T)
  } catch {
    return null
  }
}

export function writeSetting(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage may be full or switched off; the setting then lasts as long as the page.
  }
}
