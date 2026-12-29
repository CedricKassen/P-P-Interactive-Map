import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import { paths } from '../paths'

/** Shown for unknown URLs and for adventures or maps that do not exist (any more). */
export function NotFoundPage() {
  const { t } = useTranslation()

  return (
    <section>
      <h2>{t('notFound.heading')}</h2>
      <p>
        <Link to={paths.adventures()}>{t('notFound.back')}</Link>
      </p>
    </section>
  )
}
