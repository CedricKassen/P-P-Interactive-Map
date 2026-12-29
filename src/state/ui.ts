import { atom } from 'jotai'

/** Transient UI state lives in Jotai; persisted domain data lives in RxDB. */
export const selectedPlaceIdAtom = atom<string | null>(null)
