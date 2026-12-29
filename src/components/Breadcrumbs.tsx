import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'

type BreadcrumbsProps = {
  /** The pages above the current one, outermost first. */
  items: { label: string; to: string }[]
}

export function Breadcrumbs({ items }: BreadcrumbsProps) {
  const { t } = useTranslation()

  return (
    <nav aria-label={t('common.breadcrumbs')}>
      <ol className="breadcrumbs">
        {items.map((item) => (
          <li key={item.to}>
            <Link to={item.to}>{item.label}</Link>
          </li>
        ))}
      </ol>
    </nav>
  )
}
