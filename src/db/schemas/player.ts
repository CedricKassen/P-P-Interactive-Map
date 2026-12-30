/**
 * A player character taking part in an adventure. The optional properties were
 * added later: records from before have none of them.
 */
export type PlayerDocType = {
  id: string
  adventureId: string
  /** The name of the character: what its token goes by. */
  name: string
  /** Who plays the character. */
  playerName?: string
  /** Its current life points. */
  hp?: number
  /** CSS hex colour, e.g. "#3b82f6". */
  color: string
  createdAt: string
}
