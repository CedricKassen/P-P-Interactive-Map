/** A player character taking part in an adventure. */
export type PlayerDocType = {
  id: string
  adventureId: string
  name: string
  /** CSS hex colour, e.g. "#3b82f6". */
  color: string
  createdAt: string
}
