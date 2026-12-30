/** Something an enemy leaves behind when it is killed, by name (see `EnemyDocType.drops`). */
export type EnemyDrop = {
  id: string
  name: string
}

/** The values of an enemy that are numbers. None has to be set. */
export const ENEMY_STATS = ['hp', 'attack', 'spellPoints', 'initiativeBonus'] as const

export type EnemyStat = (typeof ENEMY_STATS)[number]

/**
 * An enemy in an adventure. Its type is an entry of the global catalogue
 * (`typeId`, kind "enemy"). It may belong to one enemy group (`groupId`);
 * without one it is ungrouped.
 *
 * What it drops is a list of names, as items on a map are: one taken from the
 * catalogue is a copy of the entry's name and keeps no tie to it.
 */
export type EnemyDocType = {
  id: string
  adventureId: string
  name: string
  /** CSS hex colour, e.g. "#3b82f6". */
  color: string
  typeId: string
  groupId?: string
  /** Its current life points. */
  hp?: number
  /** Its attack value. */
  attack?: number
  spellPoints?: number
  /** Added to its initiative roll; negative for a penalty. */
  initiativeBonus?: number
  /** Whether the players have slain it. It stays where it is, and is shown faded. */
  slain?: boolean
  /** What it drops when it is killed, in the order it was added. */
  drops?: EnemyDrop[]
  createdAt: string
}
