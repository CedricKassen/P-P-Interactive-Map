import { useEffect, useRef } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlacementKind } from '../../db/schemas/placement'

export type FloorSummary = {
  floor: number
  rooms: number
  tokens: { id: string; kind: PlacementKind; color: string }[]
}

type FloorRailProps = {
  /** The floors worth showing: those with something on them, and the one that is shown. */
  floors: FloorSummary[]
  current: number
  onChange: (floor: number) => void
  /** Offers a new floor above the highest and below the lowest. */
  canAdd: boolean
}

/** As many tokens are drawn as dots; the rest is a number. */
const MAX_DOTS = 4

/**
 * The floors of the map, highest first, each with what is on it: this is both
 * the way to another floor and the overview of where things are.
 */
export function FloorRail({ floors, current, onChange, canAdd }: FloorRailProps) {
  const { t } = useTranslation()
  const sorted = [...floors].sort((a, b) => b.floor - a.floor)
  const highest = sorted[0]?.floor ?? current
  const lowest = sorted.at(-1)?.floor ?? current

  // Where the floors scroll, the one that is shown is brought into sight.
  const rail = useRef<HTMLDivElement>(null)
  useEffect(() => {
    rail.current
      ?.querySelector('[aria-pressed="true"]')
      ?.scrollIntoView?.({ block: 'nearest', inline: 'nearest' })
  }, [current])

  return (
    <div ref={rail} className="floor-rail" role="group" aria-label={t('map.floor.label')}>
      {canAdd && (
        <button type="button" className="floor-add" onClick={() => onChange(highest + 1)}>
          <span aria-hidden="true">+</span> {t('map.floor.addAbove')}
        </button>
      )}
      {sorted.map(({ floor, rooms, tokens }) => (
        <button
          key={floor}
          type="button"
          aria-pressed={floor === current}
          aria-label={t('map.floor.summary', { number: floor, rooms, tokens: tokens.length })}
          onClick={() => onChange(floor)}
        >
          <strong>{floor}</strong>
          {canAdd && <span className="floor-rooms">{t('map.floor.rooms', { count: rooms })}</span>}
          {tokens.length > 0 && (
            <span className="floor-tokens" aria-hidden="true">
              {tokens.slice(0, MAX_DOTS).map((token) => (
                <span
                  key={token.id}
                  className="swatch"
                  data-kind={token.kind}
                  style={{ backgroundColor: token.color }}
                />
              ))}
              {tokens.length > MAX_DOTS && <small>+{tokens.length - MAX_DOTS}</small>}
            </span>
          )}
        </button>
      ))}
      {canAdd && (
        <button type="button" className="floor-add" onClick={() => onChange(lowest - 1)}>
          <span aria-hidden="true">+</span> {t('map.floor.addBelow')}
        </button>
      )}
    </div>
  )
}
