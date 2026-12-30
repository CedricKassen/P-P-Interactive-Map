import { atom, useAtomValue, useSetAtom } from 'jotai'
import { useTranslation } from 'react-i18next'
import { sessionAtom } from '../../state/session'
import { Icon } from '../ui/Icon'

/** Whether the dialog about sharing a session is open. It is rendered by `SessionHost`. */
export const sessionDialogAtom = atom(false)

/** What the session is called where there is room for a word or two. */
export function useSessionLabel(): string {
  const { t } = useTranslation()
  const session = useAtomValue(sessionAtom)
  if (session.role === 'host') return t('session.button.hosting', { count: session.guests })
  if (session.role === 'guest') return t('session.button.joined')
  return t('session.button.idle')
}

/** Opens the dialog, and shows on every screen whether a session is running. */
export function SessionButton() {
  const session = useAtomValue(sessionAtom)
  const open = useSetAtom(sessionDialogAtom)
  const label = useSessionLabel()
  const trouble =
    (session.role === 'guest' && session.status !== 'connected') ||
    (session.role === 'host' && session.status === 'offline')

  return (
    <button
      type="button"
      className="labelled session-button"
      data-session={session.role === 'none' ? undefined : trouble ? 'trouble' : 'on'}
      onClick={() => open(true)}
    >
      <Icon name="devices" />
      <span>{label}</span>
    </button>
  )
}
