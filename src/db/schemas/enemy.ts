/**
 * An enemy in an adventure. Its type is an entry of the global catalogue
 * (`typeId`, kind "enemy"). It may belong to one enemy group (`groupId`);
 * without one it is ungrouped.
 */
export type EnemyDocType = {
  id: string
  adventureId: string
  name: string
  /** CSS hex colour, e.g. "#3b82f6". */
  color: string
  typeId: string
  groupId?: string
  createdAt: string
}
