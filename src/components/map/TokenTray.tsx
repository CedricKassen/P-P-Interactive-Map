import { useTranslation } from 'react-i18next'
import { Link } from 'react-router'
import type { Point } from '../../db/placements'
import type { MapCharacter } from '../../hooks/useMapData'
import { usePointerDrag } from '../../hooks/usePointerDrag'
import { paths } from '../../paths'

type TokenTrayProps = {
  adventureId: string
  characters: MapCharacter[]
  /** The floor that is shown: placed characters on other floors say where they are. */
  floor: number
  /** The character waiting to be placed with a tap on the map, if any. */
  placingId: string | null
  /** A character that is not on the map was tapped: it is to be placed (or no longer). */
  onPick: (character: MapCharacter | null) => void
  /** A character that is not on the map was dragged and let go at this window position. */
  onDrop: (character: MapCharacter, at: Point) => void
  /** A character that is on the map was tapped: show where it is. */
  onLocate: (character: MapCharacter) => void
}

/**
 * The adventure's players and enemies, by whether they are on this map.
 *
 * Those that are not get there in two taps (one here, one on the map), which
 * works with one hand and with a keyboard, or by being dragged over. The drag
 * uses pointer events rather than HTML drag and drop, so it works the same
 * with mouse, pen and touch.
 */
export function TokenTray({
  adventureId,
  characters,
  floor,
  placingId,
  onPick,
  onDrop,
  onLocate,
}: TokenTrayProps) {
  const { t } = useTranslation()
  const { drag, handlers, wasDrag } = usePointerDrag<MapCharacter>(onDrop)

  if (characters.length === 0) {
    return (
      <div className="token-tray">
        <p>{t('map.tray.none')}</p>
        <Link to={paths.adventure(adventureId)}>{t('map.tray.addOnAdventure')}</Link>
      </div>
    )
  }

  const unplaced = characters.filter((character) => !character.token)
  const placed = characters.filter((character) => character.token)
  const swatch = (character: MapCharacter) => (
    <>
      <span
        className="swatch"
        data-kind={character.kind}
        style={{ backgroundColor: character.color }}
        aria-hidden="true"
      />
      <span className="visually-hidden">{t(`map.tray.${character.kind}`)}</span>
    </>
  )

  return (
    <div className="token-tray">
      <section aria-labelledby="tray-unplaced">
        <h3 id="tray-unplaced">{t('map.tray.unplaced')}</h3>
        {unplaced.length === 0 ? (
          <p>{t('map.tray.allPlaced')}</p>
        ) : (
          <>
            <p>{t('map.tray.unplacedHint')}</p>
            <ul>
              {unplaced.map((character) => (
                <li key={character.id}>
                  <button
                    type="button"
                    className="tray-item tray-item-unplaced"
                    aria-pressed={character.id === placingId}
                    aria-label={t('map.tray.place', { name: character.name })}
                    onClick={() => {
                      if (wasDrag()) return
                      onPick(character.id === placingId ? null : character)
                    }}
                    {...handlers(character)}
                  >
                    {swatch(character)}
                    <span aria-hidden="true">{character.name}</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
      </section>

      {placed.length > 0 && (
        <section aria-labelledby="tray-placed">
          <h3 id="tray-placed">{t('map.tray.placed')}</h3>
          <ul>
            {placed.map((character) => (
              <li key={character.id}>
                <button
                  type="button"
                  className="tray-item"
                  aria-label={t('map.tray.locate', { name: character.name })}
                  onClick={() => onLocate(character)}
                >
                  {swatch(character)}
                  <span aria-hidden="true">{character.name}</span>
                  {character.token!.floor !== floor && (
                    <small>{t('map.floor.name', { number: character.token!.floor })}</small>
                  )}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {drag && (
        <div className="map-drag-ghost" style={{ left: drag.at.x, top: drag.at.y }}>
          <span
            className="swatch"
            data-kind={drag.item.kind}
            style={{ backgroundColor: drag.item.color }}
          />
          <span>{drag.item.name}</span>
        </div>
      )}
    </div>
  )
}
