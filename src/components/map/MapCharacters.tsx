import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { Point } from '../../db/placements'
import type { CharacterKind } from '../../db/schemas/placement'
import { ColorSwatch } from '../ColorSwatch'

export type MapCharacter = {
  id: string
  kind: CharacterKind
  name: string
  color: string
  placed: boolean
  /** The floor it stands on, if it is placed. */
  floor?: number
}

type MapCharactersProps = {
  characters: MapCharacter[]
  /** The floor that is shown: placed characters on other floors say where they are. */
  floor: number
  /** A character that is not on the map yet was dropped at this window position. */
  onDrop: (character: MapCharacter, at: Point) => void
  onRemove: (character: MapCharacter) => void
}

/**
 * The adventure's players and enemies. Those not on this map yet can be dragged
 * onto the canvas; those already on it can be removed.
 *
 * The drag uses pointer events rather than HTML drag and drop, so it works the
 * same with mouse, pen and touch.
 */
export function MapCharacters({ characters, floor, onDrop, onRemove }: MapCharactersProps) {
  const { t } = useTranslation()
  /** The character being dragged, and where the pointer is in the window. */
  const [drag, setDrag] = useState<{ character: MapCharacter; at: Point } | null>(null)

  if (characters.length === 0) return <p>{t('map.noCharacters')}</p>

  const list = (kind: CharacterKind, heading: string) => {
    const ofKind = characters.filter((character) => character.kind === kind)
    if (ofKind.length === 0) return null
    const headingId = `map-${kind}-heading`

    return (
      <section aria-labelledby={headingId}>
        <h3 id={headingId}>{heading}</h3>
        <ul>
          {ofKind.map((character) =>
            character.placed ? (
              <li key={character.id}>
                <ColorSwatch color={character.color} />
                <span>{character.name}</span>
                {character.floor !== floor && (
                  <small>{t('map.floor.name', { number: character.floor })}</small>
                )}
                <button
                  type="button"
                  aria-label={t('map.remove', { name: character.name })}
                  onClick={() => onRemove(character)}
                >
                  {t('map.removeShort')}
                </button>
              </li>
            ) : (
              <li
                key={character.id}
                className="map-character-draggable"
                onPointerDown={(event) => {
                  if (event.button !== 0) return
                  try {
                    // Keeps the events coming to this item while the pointer is elsewhere.
                    event.currentTarget.setPointerCapture(event.pointerId)
                  } catch {
                    // Not every environment can capture every pointer.
                  }
                  setDrag({ character, at: { x: event.clientX, y: event.clientY } })
                }}
                onPointerMove={(event) => {
                  if (drag) setDrag({ ...drag, at: { x: event.clientX, y: event.clientY } })
                }}
                onPointerUp={(event) => {
                  if (drag) onDrop(drag.character, { x: event.clientX, y: event.clientY })
                  setDrag(null)
                }}
                onPointerCancel={() => setDrag(null)}
              >
                <ColorSwatch color={character.color} />
                <span>{character.name}</span>
              </li>
            ),
          )}
        </ul>
      </section>
    )
  }

  return (
    <aside className="map-characters" aria-label={t('map.characters')}>
      <p>{t('map.dragHint')}</p>
      {list('player', t('players.heading'))}
      {list('enemy', t('enemies.heading'))}
      {drag && (
        <div className="map-drag-ghost" style={{ left: drag.at.x, top: drag.at.y }}>
          <ColorSwatch color={drag.character.color} />
          <span>{drag.character.name}</span>
        </div>
      )}
    </aside>
  )
}
