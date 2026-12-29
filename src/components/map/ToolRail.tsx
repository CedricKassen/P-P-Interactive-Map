import { useTranslation } from 'react-i18next'
import { Icon } from '../ui/Icon'
import { TOOLS, type Tool } from './editTools'

/** The editing tools. Each also answers to the number key shown on it (see `MapWorkspace`). */
export function ToolRail({ tool, onChange }: { tool: Tool; onChange: (tool: Tool) => void }) {
  const { t } = useTranslation()

  return (
    <div className="tool-rail" role="toolbar" aria-label={t('map.edit.tools')}>
      {TOOLS.map((name, index) => (
        <button
          key={name}
          type="button"
          aria-pressed={tool === name}
          aria-keyshortcuts={String(index + 1)}
          onClick={() => onChange(name)}
        >
          <Icon name={name} />
          <span>{t(`map.edit.tool.${name}`)}</span>
          <kbd aria-hidden="true">{index + 1}</kbd>
        </button>
      ))}
    </div>
  )
}
