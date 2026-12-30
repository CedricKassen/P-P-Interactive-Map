import { useAtom, useAtomValue, useSetAtom } from 'jotai'
import { useEffect, useRef, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useLocation, useNavigate, useSearchParams } from 'react-router'
import { paths } from '../../paths'
import {
  directedViewAtom,
  endSessionAtom,
  joinSessionAtom,
  resumeSessionAtom,
  sessionAtom,
  waitingForHostAtom,
  type SessionState,
} from '../../state/session'
import { useToast } from '../../state/toasts'
import { sessionDialogAtom } from './SessionButton'
import { JOIN_PARAM, SessionDialog } from './SessionDialog'

/**
 * What a shared session needs on every screen: it is picked up again after a
 * reload, a link to one is followed, its dialog is shown, and what happens to
 * the connection is said. A guest is kept inside the adventure the host shares
 * and taken to the map the host wants looked at. While a session is being joined for the first time
 * that takes the place of the screens: they would show this device's own data.
 */
export function SessionHost({ children }: { children: ReactNode }) {
  const { t } = useTranslation()
  const toast = useToast()
  const session = useAtomValue(sessionAtom)
  const waiting = useAtomValue(waitingForHostAtom)
  const resume = useSetAtom(resumeSessionAtom)
  const join = useSetAtom(joinSessionAtom)
  const end = useSetAtom(endSessionAtom)
  const [dialogOpen, setDialogOpen] = useAtom(sessionDialogAtom)
  const [search, setSearch] = useSearchParams()

  // A link to a session wins over the one this device was in.
  const linked = search.get(JOIN_PARAM)
  useEffect(() => {
    if (!linked) {
      resume()
      return
    }
    void join(linked)
    setSearch(
      (current) => {
        current.delete(JOIN_PARAM)
        return current
      },
      { replace: true },
    )
  }, [linked, join, resume, setSearch])

  // A guest has the one adventure, wherever it was when it joined.
  const { pathname } = useLocation()
  const navigate = useNavigate()
  const home = session.role === 'guest' && !waiting ? session.adventureId : undefined
  useEffect(() => {
    if (!home) return
    const inside =
      pathname === paths.adventure(home) || pathname.startsWith(`${paths.adventure(home)}/`)
    if (!inside) void navigate(paths.adventure(home), { replace: true })
  }, [home, pathname, navigate])

  // The host says which map to look at; the map screen does the rest. Followed once
  // each time: afterwards the guest is free to go elsewhere.
  const directed = useAtomValue(directedViewAtom)
  const taken = useRef(0)
  useEffect(() => {
    if (!directed || !home || taken.current === directed.number) return
    taken.current = directed.number
    const map = paths.map(home, directed.view.mapId)
    if (pathname !== map && pathname !== paths.mapEdit(home, directed.view.mapId))
      void navigate(map)
  }, [directed, home, pathname, navigate])

  const before = useRef<SessionState>(session)
  useEffect(() => {
    const was = before.current
    before.current = session
    const key = 'session'
    if (session.role === 'guest') {
      if (session.status === 'connected' && (was.role !== 'guest' || was.status !== 'connected'))
        toast({ message: t('session.toast.connected'), key })
      if (session.status === 'reconnecting' && was.role === 'guest' && was.status === 'connected')
        toast({ message: t('session.toast.lost'), key, sticky: true })
    } else if (session.role === 'host') {
      if (was.role === 'host' && session.guests > was.guests)
        toast({ message: t('session.toast.guestJoined', { count: session.guests }), key })
      if (was.role === 'host' && session.guests < was.guests)
        toast({ message: t('session.toast.guestLeft', { count: session.guests }), key })
    } else if (session.error && was.role !== 'none') {
      toast({ message: t(`session.error.${session.error}`), key, sticky: true })
    }
  }, [session, t, toast])

  return (
    <>
      {waiting && session.role === 'guest' ? (
        <div className="page session-waiting" role="status">
          <p>{t('session.joining', { code: session.code })}</p>
          <button type="button" onClick={() => end()}>
            {t('common.cancel')}
          </button>
        </div>
      ) : (
        children
      )}
      {dialogOpen && <SessionDialog onClose={() => setDialogOpen(false)} />}
    </>
  )
}
