/**
 * A group of enemies within an adventure. It has no properties of its own yet:
 * enemies point at it through their `groupId`, and it is deleted once no enemy does.
 */
export type EnemyGroupDocType = {
  id: string
  adventureId: string
  createdAt: string
}
