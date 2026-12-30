import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import type { PlanEdit } from '../../db/plan'
import { SIDES } from '../../db/schemas/connection'
import type { Tool } from './editTools'
import type { FloorPlan, PlanRoom } from './plan'
import { doorInWall, hallwayBetween, stairsInRoom } from './planActions'
import type { LabelledItem } from './planLabels'

type InspectorProps = {
  tool: Tool
  /** What is selected, if anything, and the room itself if it is one. */
  item: LabelledItem | null
  room: PlanRoom | null
  /** The floor that is shown. */
  floorPlan: FloorPlan
  onEdit: (edit: PlanEdit) => void
  /** Something could not be added; the message says why. */
  onRefuse: (message: string) => void
  /** Left out for a tool that is not about the floor plan. */
  onAddRoom?: () => void
}

/**
 * What is selected on the floor plan, with everything that can be done to it
 * as plain controls: naming a room, resizing it a cell at a time, and adding
 * doors, stairs and hallways to it without pointing at the map.
 * With nothing selected it shrinks to a line that says what can be selected
 * with the current tool and, for the tools that work on the floor plan, offers a room.
 */
export function Inspector({
  tool,
  item,
  room,
  floorPlan,
  onEdit,
  onRefuse,
  onAddRoom,
}: InspectorProps) {
  const { t } = useTranslation()

  if (!item) {
    // Nothing to edit: the section stays, small, and says what would fill it.
    const what = tool === 'note' || tool === 'actor' ? tool : 'plan'
    return (
      <section className="inspector inspector-empty" aria-label={t('map.inspector.label')}>
        <p>{t(`map.inspector.empty.${what}`)}</p>
        {onAddRoom && (
          <button type="button" onClick={onAddRoom}>
            {t('map.inspector.addRoom')}
          </button>
        )}
      </section>
    )
  }

  const remove = (
    <button type="button" className="danger" onClick={() => onEdit({ type: 'delete', ...item })}>
      {t('common.delete', { name: item.label })}
    </button>
  )

  if (!room) {
    return (
      <section className="inspector" aria-labelledby="inspector-heading">
        <h2 id="inspector-heading">{item.label}</h2>
        {remove}
      </section>
    )
  }

  const others = floorPlan.rooms.filter((other) => other.id !== room.id)
  const add = (edit: PlanEdit | null, refusal: string) => (edit ? onEdit(edit) : onRefuse(refusal))
  const stepper = (label: string, value: number, axis: 'x' | 'y') => (
    <div role="group" aria-label={label} className="stepper">
      <span>{label}</span>
      <div>
        <button
          type="button"
          className="icon-button"
          aria-label={t('map.inspector.smaller', { what: label })}
          disabled={value <= 1}
          onClick={() => onEdit({ type: 'growRoom', id: room.id, by: { x: 0, y: 0, [axis]: -1 } })}
        >
          −
        </button>
        <output>{value}</output>
        <button
          type="button"
          className="icon-button"
          aria-label={t('map.inspector.larger', { what: label })}
          onClick={() => onEdit({ type: 'growRoom', id: room.id, by: { x: 0, y: 0, [axis]: 1 } })}
        >
          +
        </button>
      </div>
    </div>
  )

  return (
    <section className="inspector" aria-labelledby="inspector-heading">
      <h2 id="inspector-heading">{t('map.plan.room', { number: room.number })}</h2>

      {/* Keyed by what is stored: the field starts over when another room is selected or an undo renames this one. */}
      <RoomName
        key={`${room.id}:${room.name ?? ''}`}
        name={room.name ?? ''}
        onRename={(name) => onEdit({ type: 'renameRoom', id: room.id, name })}
      />

      <div className="steppers">
        {stepper(t('map.inspector.width'), room.width, 'x')}
        {stepper(t('map.inspector.height'), room.height, 'y')}
      </div>

      <div role="group" aria-labelledby="inspector-add" className="inspector-add">
        <h3 id="inspector-add">{t('map.inspector.addHere')}</h3>
        <div role="group" aria-label={t('map.inspector.door')} className="button-row">
          <span>{t('map.inspector.door')}</span>
          {SIDES.map((side) => (
            <button
              key={side}
              type="button"
              aria-label={t('map.inspector.doorIn', { wall: t(`map.inspector.wall.${side}`) })}
              onClick={() => add(doorInWall(room, side, floorPlan), t('map.inspector.wallFull'))}
            >
              {t(`map.inspector.wall.${side}`)}
            </button>
          ))}
        </div>
        <div className="button-row">
          {([true, false] as const).map((up) => (
            <button
              key={String(up)}
              type="button"
              onClick={() => add(stairsInRoom(room, up, floorPlan), t('map.inspector.roomFull'))}
            >
              {t(up ? 'map.edit.tool.stairsUp' : 'map.edit.tool.stairsDown')}
            </button>
          ))}
        </div>
        {others.length > 0 && <HallwayTo room={room} others={others} onEdit={onEdit} />}
      </div>

      {remove}
    </section>
  )
}

function RoomName({ name, onRename }: { name: string; onRename: (name: string) => void }) {
  const { t } = useTranslation()
  const [value, setValue] = useState(name)
  const commit = () => {
    if (value.trim() !== name) onRename(value)
  }

  return (
    <label className="field">
      {t('map.inspector.name')}
      <input
        value={value}
        maxLength={40}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          if (event.key === 'Enter') commit()
        }}
      />
    </label>
  )
}

function HallwayTo({
  room,
  others,
  onEdit,
}: {
  room: PlanRoom
  others: PlanRoom[]
  onEdit: (edit: PlanEdit) => void
}) {
  const { t } = useTranslation()
  const [chosenId, setChosenId] = useState('')
  // Falls back to the first room, also when the chosen one has been deleted meanwhile.
  const target = others.find((other) => other.id === chosenId) ?? others[0]!

  return (
    <div className="button-row">
      <label className="field">
        {t('map.inspector.hallwayTo')}
        <select value={target.id} onChange={(event) => setChosenId(event.target.value)}>
          {others.map((other) => (
            <option key={other.id} value={other.id}>
              {other.name
                ? t('map.plan.namedRoom', { number: other.number, name: other.name })
                : t('map.plan.room', { number: other.number })}
            </option>
          ))}
        </select>
      </label>
      <button type="button" onClick={() => onEdit(hallwayBetween(room, target))}>
        {t('map.inspector.connect')}
      </button>
    </div>
  )
}
