import { useTranslation } from 'react-i18next'
import { restore, type Deleted } from '../db/trash'
import { useToast } from '../state/toasts'
import { useDatabase } from './useDatabase'

/**
 * Deleting without a question, but with a way back: whatever was deleted is
 * kept in memory and offered for undoing in a toast. It lasts as long as the
 * toast is there; after that, and after a reload, the deletion stands.
 *
 * @returns a function that runs a delete and reports it. It resolves to
 * whether anything was deleted (`remove` may refuse by returning null).
 */
export function useDeleteWithUndo() {
  const { t } = useTranslation()
  const db = useDatabase()
  const toast = useToast()

  return async (name: string, remove: () => Promise<Deleted | null>): Promise<boolean> => {
    let deleted: Deleted | null
    try {
      deleted = await remove()
    } catch {
      toast({ message: t('common.failed') })
      return false
    }
    if (!deleted) return false
    const kept = deleted
    toast({
      message: t('common.deleted', { name }),
      action: {
        label: t('common.undo'),
        run: () =>
          void restore(db, kept).then(
            () => toast({ message: t('common.restored', { name }) }),
            () => toast({ message: t('common.failed') }),
          ),
      },
    })
    return true
  }
}
