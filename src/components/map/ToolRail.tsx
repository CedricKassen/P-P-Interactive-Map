import { useTranslation } from 'react-i18next'
import { Icon } from '../ui/Icon'
import { Fragment } from 'react'
import { DRAWING_TOOLS, TOOLS, type Tool } from './editTools'

/**
 * The editing tools. Each also answers to the number key shown on it (see
 * `MapWorkspace`). Those that draw something new on the floor plan stand
 * together, ruled off from the ones before and after them.
 */
export function ToolRail({ tool, onChange }: { tool: Tool; onChange: (tool: Tool) => void }) {
  const { t } = useTranslation()

  return (
    <div className="tool-rail" role="toolbar" aria-label={t('map.edit.tools')}>
      {TOOLS.map((name, index) => (
        <Fragment key={name}>
          {index > 0 &&
            DRAWING_TOOLS.includes(name) !== DRAWING_TOOLS.includes(TOOLS[index - 1]!) && (
              <div role="separator" />
            )}
          <button
            type="button"
            aria-pressed={tool === name}
            aria-keyshortcuts={String(index + 1)}
            onClick={() => onChange(name)}
          >
            <Icon name={name} />
            <span>{t(`map.edit.tool.${name}`)}</span>
            <kbd aria-hidden="true">{index + 1}</kbd>
          </button>
        </Fragment>
      ))}
    </div>
  )
}
