import { useAtom } from 'jotai'
import { useEffect } from 'react'
import { useTranslation } from 'react-i18next'
import { toastsAtom, type Toast } from '../state/toasts'
import { Icon } from './ui/Icon'

/** How long a toast stays, in milliseconds. Longer if it offers something to do. */
const STAY = 5000
const STAY_WITH_ACTION = 9000

/**
 * Shows the toasts. The region is always in the document, so that assistive
 * technology announces what appears in it.
 */
export function Toaster() {
  const [toasts, setToasts] = useAtom(toastsAtom)
  const dismiss = (id: number) => setToasts((all) => all.filter((toast) => toast.id !== id))

  return (
    <div className="toaster" role="status" aria-live="polite">
      {toasts.map((toast) => (
        <ToastItem key={toast.id} toast={toast} onDismiss={() => dismiss(toast.id)} />
      ))}
    </div>
  )
}

function ToastItem({ toast, onDismiss }: { toast: Toast; onDismiss: () => void }) {
  const { t } = useTranslation()

  useEffect(() => {
    if (toast.sticky) return
    const timer = setTimeout(onDismiss, toast.action ? STAY_WITH_ACTION : STAY)
    return () => clearTimeout(timer)
    // One timer per toast: `onDismiss` is a new function on every render.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [toast.id])

  return (
    <div className="toast">
      <span>{toast.message}</span>
      {toast.action && (
        <button
          type="button"
          className="toast-action"
          onClick={() => {
            toast.action!.run()
            onDismiss()
          }}
        >
          {toast.action.label}
        </button>
      )}
      <button
        type="button"
        className="icon-button"
        aria-label={t('common.dismiss')}
        onClick={onDismiss}
      >
        <Icon name="close" />
      </button>
    </div>
  )
}
