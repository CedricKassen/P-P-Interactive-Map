import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { ItemChanges } from '../../db/items'
import type { MapItem } from '../../hooks/useMapData'
import { DoneToggle } from '../adventure/DoneToggle'

type ItemInspectorProps = {
  item: MapItem
  onChange: (changes: ItemChanges) => void
}

/**
 * The selected item: what it is called and its colour, under a heading of the
 * panel that folds it away. In the editor it takes the place of the floor plan's inspector. What else can be done with it (another floor, off
 * the map, into the catalogue) is in the bar over the map, as for every token.
 */
export function ItemInspector({ item, onChange }: ItemInspectorProps) {
  const { t } = useTranslation()

  return (
    <div className="inspector">
      {/* Keyed by what is stored: the field starts over when another item is selected or an undo renames this one. */}
      <ItemName
        key={`${item.id}:${item.name}`}
        name={item.name}
        onCommit={(name) => onChange({ name })}
      />
      <label className="field">
        {t('common.color')}
        <input
          type="color"
          value={item.color}
          onChange={(event) => onChange({ color: event.target.value })}
        />
      </label>
      <DoneToggle
        label={t('items.pickedUp')}
        fullLabel={t('items.pickedUpNamed', { name: item.name })}
        checked={!!item.pickedUp}
        onChange={(pickedUp) => onChange({ pickedUp })}
      />
    </div>
  )
}

function ItemName({ name, onCommit }: { name: string; onCommit: (name: string) => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(name)
  /** A blank name is not a name: the item keeps the one it has. */
  const commit = () => {
    const trimmed = value.trim()
    if (trimmed && trimmed !== name) onCommit(trimmed)
    else setValue(name)
  }

  return (
    <label className="field">
      {t('map.item.name')}
      <input
        value={value}
        maxLength={80}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit()
        }}
      />
    </label>
  )
}
