/**
 * A group of enemies within an adventure. Enemies point at it through their
 * `groupId`, and it is deleted once no enemy does. Without a `name` it goes by
 * its place among the adventure's groups ("Group 2").
 */
export type EnemyGroupDocType = {
  id: string
  adventureId: string
  name?: string
  createdAt: string
}
