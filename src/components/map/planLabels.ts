import type { TFunction } from 'i18next'
import type { FloorPlan, Plan, PlanSelection } from './plan'

export type LabelledItem = PlanSelection & { label: string }

/**
 * Every room and connection on a floor with the name it goes by, for the
 * buttons that stand in for what is painted and for whoever acts on a selection.
 */
export function labelItems(plan: Plan, floorPlan: FloorPlan, t: TFunction): LabelledItem[] {
  const numberOf = new Map(plan.rooms.map((room) => [room.id, room.number]))
  const shown = (kind: 'doors' | 'hallways' | 'stairs', id: string) =>
    floorPlan[kind].some((item) => item.id === id)
  return [
    ...floorPlan.rooms.map((room) => ({
      kind: 'room' as const,
      id: room.id,
      label: room.name
        ? t('map.plan.namedRoom', { number: room.number, name: room.name })
        : t('map.plan.room', { number: room.number }),
    })),
    ...plan.doors
      .filter((door) => shown('doors', door.id))
      .map((door) => ({
        kind: 'door' as const,
        id: door.id,
        label: t('map.plan.door', { number: numberOf.get(door.roomId) }),
      })),
    ...plan.hallways
      .filter((hallway) => shown('hallways', hallway.id))
      .map((hallway) => ({
        kind: 'hallway' as const,
        id: hallway.id,
        label: t('map.plan.hallway', {
          from: numberOf.get(hallway.roomId),
          to: numberOf.get(hallway.toRoomId),
        }),
      })),
    ...plan.stairs
      .filter((stairs) => shown('stairs', stairs.id))
      .map((stairs) => ({
        kind: 'stairs' as const,
        id: stairs.id,
        label: t(stairs.direction === 'up' ? 'map.plan.stairsUp' : 'map.plan.stairsDown', {
          number: numberOf.get(stairs.roomId),
        }),
      })),
  ]
}

export const itemKey = (item: PlanSelection) => `${item.kind}:${item.id}`
