import { useAtomValue, useSetAtom } from 'jotai'
import { useEffect, useId, useRef, useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { useLiveQuery } from 'dexie-react-hooks'
import { useHref, useLocation, useMatch, useNavigate } from 'react-router'
import { paths } from '../../paths'
import { databaseAtom } from '../../state/database'
import {
  CODE_LENGTH,
  endSessionAtom,
  followAtom,
  joinSessionAtom,
  normalizeCode,
  sessionAtom,
  startHostingAtom,
} from '../../state/session'
import { useToast } from '../../state/toasts'
import { QrCode } from './QrCode'

/** The name of the parameter a link to a session carries its code in. */
export const JOIN_PARAM = 'join'

/** A code in two halves, as it is easier read out and typed. */
const spaced = (code: string) => `${code.slice(0, 3)} ${code.slice(3)}`

/**
 * Starts, joins and ends a session shared with other devices, and shows the
 * host how the others get in. Rendered only while open.
 */
export function SessionDialog({ onClose }: { onClose: () => void }) {
  const { t } = useTranslation()
  const session = useAtomValue(sessionAtom)
  const startHosting = useSetAtom(startHostingAtom)
  const join = useSetAtom(joinSessionAtom)
  const end = useSetAtom(endSessionAtom)
  const setFollow = useSetAtom(followAtom)
  const navigate = useNavigate()
  // What can be shared is the adventure that is open; what is shared has its name said.
  // Both are this device's own, whatever the screens show.
  const db = useAtomValue(databaseAtom)
  const openId = useMatch('/:adventureId/*')?.params.adventureId ?? ''
  const namedId = session.role === 'host' ? session.adventureId : openId
  const name = useLiveQuery(
    async () => (await db.adventures.get(namedId))?.name ?? null,
    [db, namedId],
  )
  const dialog = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  const [code, setCode] = useState('')
  const [joining, setJoining] = useState(false)

  useEffect(() => {
    const element = dialog.current
    if (!element || element.open) return
    element.showModal()
    return () => element.close()
  }, [])

  // Whoever joined from here is where they wanted to be: the dialog is in the way now.
  const joined = joining && session.role === 'guest' && session.status === 'connected'
  useEffect(() => {
    if (joined) onClose()
  }, [joined, onClose])

  function handleJoin(event: FormEvent) {
    event.preventDefault()
    const entered = normalizeCode(code)
    if (entered.length !== CODE_LENGTH) return
    setJoining(true)
    // The host's adventures are other ones: start at their list.
    void navigate(paths.adventures())
    void join(entered)
  }

  function leave() {
    end()
    void navigate(paths.adventures())
    onClose()
  }

  return (
    <dialog
      ref={dialog}
      className="confirm session"
      aria-labelledby={titleId}
      onCancel={(event) => {
        event.preventDefault()
        onClose()
      }}
    >
      {session.role === 'host' ? (
        <>
          <h2 id={titleId}>{t('session.host.title', { name: name ?? '' })}</h2>
          <p>{t('session.host.intro')}</p>
          <HostInvitation code={session.code} adventureId={session.adventureId} />
          <label className="session-follow">
            <input
              type="checkbox"
              checked={session.follow}
              onChange={(event) => setFollow(event.target.checked)}
            />
            <span>
              {t('session.follow.label')}
              <small>{t('session.follow.hint')}</small>
            </span>
          </label>
          <p role="status" className="session-status">
            {session.status === 'starting'
              ? t('session.host.starting')
              : t('session.host.guests', { count: session.guests })}
            {session.status === 'offline' && <small>{t('session.host.offline')}</small>}
          </p>
          <div className="confirm-actions">
            <button type="button" autoFocus onClick={onClose}>
              {t('session.close')}
            </button>
            <button type="button" className="danger" onClick={() => end()}>
              {t('session.host.stop')}
            </button>
          </div>
        </>
      ) : session.role === 'guest' ? (
        <>
          <h2 id={titleId}>{t('session.guest.title', { code: spaced(session.code) })}</h2>
          <p role="status" className="session-status">
            {t(`session.guest.${session.status}`)}
          </p>
          <p>{t('session.guest.hint')}</p>
          <div className="confirm-actions">
            <button type="button" autoFocus onClick={onClose}>
              {t('session.close')}
            </button>
            <button type="button" className="danger" onClick={leave}>
              {t('session.guest.leave')}
            </button>
          </div>
        </>
      ) : (
        <>
          <h2 id={titleId}>{t('session.idle.title')}</h2>
          <p>{t('session.idle.intro')}</p>
          {session.error && (
            <p role="alert" className="session-error">
              {t(`session.error.${session.error}`)}
            </p>
          )}
          <section className="session-choice">
            <h3>{t('session.idle.hostHeading')}</h3>
            <p>{t('session.idle.hostHint')}</p>
            {name ? (
              <button type="button" className="primary" onClick={() => void startHosting(openId)}>
                {t('session.idle.host', { name })}
              </button>
            ) : (
              name === null && <p className="session-first">{t('session.idle.openFirst')}</p>
            )}
          </section>
          <section className="session-choice">
            <h3>{t('session.idle.joinHeading')}</h3>
            <p>{t('session.idle.joinHint')}</p>
            <form className="add-form" onSubmit={handleJoin}>
              <label>
                {t('session.idle.code')}{' '}
                <input
                  className="session-code-input"
                  value={code}
                  onChange={(event) => setCode(event.target.value)}
                  autoComplete="off"
                  autoCapitalize="characters"
                  spellCheck={false}
                  size={CODE_LENGTH + 2}
                />
              </label>
              <button type="submit" disabled={normalizeCode(code).length !== CODE_LENGTH}>
                {t('session.idle.join')}
              </button>
            </form>
          </section>
          <div className="confirm-actions">
            <button type="button" onClick={onClose}>
              {t('session.close')}
            </button>
          </div>
        </>
      )}
    </dialog>
  )
}

/** How another device gets in: the code to type, or a link to the screen the host is on. */
function HostInvitation({ code, adventureId }: { code: string; adventureId: string }) {
  const { t } = useTranslation()
  const toast = useToast()
  const { pathname } = useLocation()
  // The others are sent to the map as it is run, not to its drawing tools; and to the
  // adventure if this device is somewhere else altogether.
  const home = paths.adventure(adventureId)
  const href = useHref({
    pathname: pathname.startsWith(`${home}/`) ? pathname.replace(/\/edit$/, '') : home,
    search: `?${JOIN_PARAM}=${code}`,
  })
  const link = new URL(href, window.location.origin).href

  async function copy() {
    try {
      await navigator.clipboard.writeText(link)
      toast({ message: t('session.host.copied'), key: 'session-copy' })
    } catch {
      toast({ message: t('common.failed'), key: 'session-copy' })
    }
  }

  return (
    <div className="session-invitation">
      <QrCode text={link} label={t('session.host.qr')} />
      <div>
        <p className="session-code-label">{t('session.host.code')}</p>
        <p className="session-code">{spaced(code)}</p>
        <p>{t('session.host.linkHint')}</p>
        <button type="button" onClick={() => void copy()}>
          {t('session.host.copy')}
        </button>
      </div>
    </div>
  )
}
