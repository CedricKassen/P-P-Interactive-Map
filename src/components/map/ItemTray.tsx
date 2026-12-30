import { useState, type FormEvent } from 'react'
import { useTranslation } from 'react-i18next'
import { ITEM_COLOR } from '../../db/items'
import type { Point } from '../../db/placements'
import type { MapItem } from '../../hooks/useMapData'
import { usePointerDrag } from '../../hooks/usePointerDrag'

type ItemTrayProps = {
  /** The items of the global catalogue: a copy of each can be placed, as often as wanted. */
  catalogue: { id: string; name: string }[]
  /** The items that lie on this map. */
  items: MapItem[]
  /** The floor that is shown: items on other floors say where they are. */
  floor: number
  /** The name of the item waiting to be placed with a tap on the map, if any. */
  placingName: string | null
  /** An item of this name is to be placed (or, with null, no longer). */
  onPick: (name: string | null) => void
  /** An item of the catalogue was dragged and let go at this window position. */
  onDrop: (name: string, at: Point) => void
  /** An item on the map was tapped: show where it is. */
  onLocate: (item: MapItem) => void
}

/**
 * The items of a map, and the two ways to a new one: named from scratch, or
 * as a copy of one in the catalogue. Either is then put down like a player or
 * an enemy, with a tap on the map, and those of the catalogue also by dragging.
 */
export function ItemTray({
  catalogue,
  items,
  floor,
  placingName,
  onPick,
  onDrop,
  onLocate,
}: ItemTrayProps) {
  const { t } = useTranslation()
  const [name, setName] = useState('')
  const { drag, handlers, wasDrag } = usePointerDrag<string>(onDrop)

  function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const trimmed = name.trim()
    if (!trimmed) return
    onPick(trimmed)
    setName('')
  }

  const swatch = (
    <>
      <span
        className="swatch"
        data-kind="item"
        style={{ backgroundColor: ITEM_COLOR }}
        aria-hidden="true"
      />
      <span className="visually-hidden">{t('map.tray.item')}</span>
    </>
  )

  return (
    <div className="token-tray">
      <form className="button-row" onSubmit={handleSubmit}>
        <label className="field">
          {t('map.items.new')}
          <input value={name} onChange={(event) => setName(event.target.value)} />
        </label>
        <button type="submit">{t('map.items.place')}</button>
      </form>

      <section aria-labelledby="tray-items-catalogue">
        <h3 id="tray-items-catalogue">{t('map.items.catalogue')}</h3>
        {catalogue.length === 0 ? (
          <p>{t('map.items.catalogueEmpty')}</p>
        ) : (
          <ul>
            {catalogue.map((entry) => (
              <li key={entry.id}>
                <button
                  type="button"
                  className="tray-item tray-item-unplaced"
                  aria-pressed={entry.name === placingName}
                  aria-label={t('map.tray.place', { name: entry.name })}
                  onClick={() => {
                    if (wasDrag()) return
                    onPick(entry.name === placingName ? null : entry.name)
                  }}
                  {...handlers(entry.name)}
                >
                  {swatch}
                  <span aria-hidden="true">{entry.name}</span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </section>

      {items.length > 0 && (
        <section aria-labelledby="tray-items-placed">
          <h3 id="tray-items-placed">{t('map.tray.placed')}</h3>
          <ul>
            {items.map((item) => (
              <li key={item.id}>
                <button
                  type="button"
                  className="tray-item"
                  aria-label={t('map.tray.locate', { name: item.name })}
                  onClick={() => onLocate(item)}
                >
                  <span
                    className="swatch"
                    data-kind="item"
                    style={{ backgroundColor: item.color }}
                    aria-hidden="true"
                  />
                  <span aria-hidden="true">{item.name}</span>
                  {item.token.floor !== floor && (
                    <small>{t('map.floor.name', { number: item.token.floor })}</small>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {drag && (
        <div className="map-drag-ghost" style={{ left: drag.at.x, top: drag.at.y }}>
          <span className="swatch" data-kind="item" style={{ backgroundColor: ITEM_COLOR }} />
          <span>{drag.item}</span>
        </div>
      )}
    </div>
  )
}
