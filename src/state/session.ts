import { atom, type Getter, type Setter } from 'jotai'
import { createDatabase, type AppDatabase } from '../db/database'
import { readSetting, writeSetting } from '../hooks/useLocalSetting'
import { hostSession, joinSession, type SharedView } from '../sync/session'
import { databaseAtom } from './database'

/**
 * A session shared with other devices (see `src/sync/`): this device hosts
 * one with an adventure of its own, or has joined one and shows the host's.
 */

export type SessionError =
  /** No session has this code (any more). */
  | 'notFound'
  /** The two devices run different versions of the app. */
  | 'version'
  /** This browser cannot connect to other devices. */
  | 'unsupported'
  /** The adventure that was shared is not on this device any more. */
  | 'gone'
  | 'failed'

export type SessionState =
  | { role: 'none'; error?: SessionError }
  | {
      role: 'host'
      code: string
      /** The adventure that is shared. */
      adventureId: string
      /** The guests are shown what this device shows: its map, floor and part of it. */
      follow: boolean
      /** `open`: devices can join. `offline`: those that have stay, but no new one finds the session. */
      status: 'starting' | 'open' | 'offline'
      guests: number
    }
  | {
      role: 'guest'
      code: string
      status: 'connecting' | 'connected' | 'reconnecting'
      /** The adventure the host shares, once it is known: the only one there is on this device meanwhile. */
      adventureId?: string
    }

/** What the host last wanted its guests to look at. A new number each time, also for the same view. */
export const directedViewAtom = atom<{ view: SharedView; number: number } | null>(null)
let directions = 0
/** The number of the last of them the map screen acted on. */
export const obeyedViewAtom = atom(0)

export const sessionAtom = atom<SessionState>({ role: 'none' })

/** The copy of the host's data this device works on while it is a guest. */
const guestDatabaseAtom = atom<AppDatabase | null>(null)

/** The database the app shows: the host's data in a session that was joined, else this device's own. */
export const activeDatabaseAtom = atom((get) => get(guestDatabaseAtom) ?? get(databaseAtom))

/** A session is being joined and there is nothing of it to show yet. */
export const waitingForHostAtom = atom(
  (get) => get(sessionAtom).role === 'guest' && !get(guestDatabaseAtom),
)

/** What ends the session that is running. */
const stopAtom = atom<{ stop(): void; show?(view: SharedView | null, keep: boolean): void } | null>(
  null,
)

/**
 * Kept apart from this device's own data, which a session never touches. It
 * stays while the session lasts, so that a reload shows the map at once, and
 * is deleted on leaving.
 */
const GUEST_DATABASE = 'pp-interactive-map-session'

/** The session to pick up again after a reload. */
const SETTING = 'session'
type Stored = { role: 'host' | 'guest'; code: string; adventureId?: string; follow?: boolean }

/** Without the letters and digits that are mistaken for each other. */
const ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'
export const CODE_LENGTH = 6

function newCode(): string {
  const random = crypto.getRandomValues(new Uint8Array(CODE_LENGTH))
  return [...random].map((byte) => ALPHABET[byte % ALPHABET.length]).join('')
}

/** A code as it was typed or pasted, in the form the codes are made in. */
export function normalizeCode(text: string): string {
  return text.toUpperCase().replace(/[^A-Z0-9]/g, '')
}

const supported = () => typeof RTCPeerConnection !== 'undefined'

/** Ends whatever runs, in a way that lets what started it know it is over. */
function stop(get: Getter, set: Setter) {
  get(stopAtom)?.stop()
  set(stopAtom, null)
}

/** The guest database of a session that was left is deleted before the next is opened. */
let cleanup: Promise<unknown> = Promise.resolve()

function discardGuestDatabase(get: Getter, set: Setter, db = get(guestDatabaseAtom)) {
  set(guestDatabaseAtom, null)
  if (!db) return
  cleanup = cleanup
    // Not under the feet of what still reads from it: the screens need a moment to switch over.
    .then(() => new Promise((resolve) => setTimeout(resolve, 1000)))
    .then(() => db.delete())
    .catch(() => undefined)
}

/**
 * Shares an adventure of this device with whoever joins.
 * @param resumed the code and settings of a session that is picked up again after a reload.
 */
export const startHostingAtom = atom(
  null,
  async (get, set, adventureId: string, resumed?: { code: string; follow?: boolean }) => {
    const code = resumed?.code ?? newCode()
    const follow = !!resumed?.follow
    stop(get, set)
    discardGuestDatabase(get, set)
    if (!supported()) {
      set(sessionAtom, { role: 'none', error: 'unsupported' })
      return
    }
    let stopped = false
    let end = () => undefined as void
    set(stopAtom, {
      stop() {
        stopped = true
        end()
      },
    })
    set(sessionAtom, { role: 'host', code, adventureId, follow, status: 'starting', guests: 0 })
    writeSetting(SETTING, { role: 'host', code, adventureId, follow } satisfies Stored)

    const [db, { openHost }] = await Promise.all([get(databaseAtom), import('../sync/peer')])
    if (stopped) return
    if (!(await db.adventures.get(adventureId))) {
      if (stopped) return
      stop(get, set)
      writeSetting(SETTING, null)
      set(sessionAtom, { role: 'none', error: 'gone' })
      return
    }
    if (stopped) return
    const update = (change: { status: 'open' | 'offline' } | { guests: number }) =>
      set(sessionAtom, (state) =>
        state.role === 'host' && !stopped ? { ...state, ...change } : state,
      )
    const session = hostSession(db, adventureId, { onGuests: (guests) => update({ guests }) })
    const transport = openHost(code, {
      connect: session.connect,
      onStatus: (status) => update({ status }),
    })
    end = () => {
      transport.close()
      session.stop()
    }
    set(stopAtom, {
      stop() {
        stopped = true
        end()
      },
      show: session.show,
    })
  },
)

/** For the host: whether the guests are shown what this device shows. */
export const followAtom = atom(null, (get, set, follow: boolean) => {
  const session = get(sessionAtom)
  if (session.role !== 'host') return
  set(sessionAtom, { ...session, follow })
  const { code, adventureId } = session
  writeSetting(SETTING, { role: 'host', code, adventureId, follow } satisfies Stored)
  // Whoever joins from now on is not sent anywhere.
  if (!follow) get(stopAtom)?.show?.(null, false)
})

/**
 * For the host: makes every guest show this part of a map. While the guests
 * follow, it is also what those who join later are shown.
 */
export const showToGuestsAtom = atom(null, (get, _set, view: SharedView) => {
  const session = get(sessionAtom)
  if (session.role === 'host') get(stopAtom)?.show?.(view, session.follow)
})

/**
 * Joins the session with this code.
 * @param resume the device was in it before a reload: it shows what it had, and keeps trying.
 */
export const joinSessionAtom = atom(
  null,
  async (get, set, text: string, resume: boolean = false) => {
    const code = normalizeCode(text)
    stop(get, set)
    if (!resume) discardGuestDatabase(get, set)
    if (!supported()) {
      set(sessionAtom, { role: 'none', error: 'unsupported' })
      return
    }
    let stopped = false
    let end = () => undefined as void
    set(stopAtom, {
      stop() {
        stopped = true
        end()
      },
    })
    set(directedViewAtom, null)
    set(sessionAtom, {
      role: 'guest',
      code,
      status: 'connecting',
      adventureId: resume ? readSetting<Stored>(SETTING)?.adventureId : undefined,
    })

    await cleanup
    const [db, { openGuest }] = await Promise.all([
      get(guestDatabaseAtom) ?? createDatabase({ name: GUEST_DATABASE }),
      import('../sync/peer'),
    ])
    if (stopped) {
      if (get(guestDatabaseAtom) !== db) db.close()
      return
    }
    // Until the host answers, a device that was in the session shows it as it last saw it.
    if (resume) set(guestDatabaseAtom, db)

    const fail = (error: SessionError) => {
      if (stopped) return
      stop(get, set)
      discardGuestDatabase(get, set, db)
      writeSetting(SETTING, null)
      set(sessionAtom, { role: 'none', error })
    }
    const status = (next: 'connected' | 'reconnecting') =>
      set(sessionAtom, (state) =>
        state.role === 'guest' && !stopped ? { ...state, status: next } : state,
      )

    const transport = openGuest(code, {
      keepTrying: resume,
      connect: (channel) =>
        joinSession(db, channel, {
          onReady(adventureId) {
            if (stopped) return
            writeSetting(SETTING, { role: 'guest', code, adventureId } satisfies Stored)
            transport.keepTrying()
            set(guestDatabaseAtom, db)
            set(sessionAtom, { role: 'guest', code, status: 'connected', adventureId })
          },
          onView(view) {
            if (!stopped) set(directedViewAtom, { view, number: ++directions })
          },
          onRefused: fail,
        }),
      onLost: () => status('reconnecting'),
      onFailed: fail,
    })
    end = () => {
      transport.close()
      // Never shown: nothing reads from it.
      if (get(guestDatabaseAtom) !== db) db.close()
    }
  },
)

/** Stops hosting, or leaves the session that was joined and returns to this device's own data. */
export const endSessionAtom = atom(null, (get, set) => {
  stop(get, set)
  discardGuestDatabase(get, set)
  writeSetting(SETTING, null)
  set(sessionAtom, { role: 'none' })
})

/** Picks up the session this device was in when the page was last open, if any. */
export const resumeSessionAtom = atom(null, (get, set) => {
  if (get(sessionAtom).role !== 'none') return
  const stored = readSetting<Stored>(SETTING)
  if (!stored?.code) return
  if (stored.role === 'host' && stored.adventureId)
    void set(startHostingAtom, stored.adventureId, stored)
  else if (stored.role === 'guest') void set(joinSessionAtom, stored.code, true)
})
