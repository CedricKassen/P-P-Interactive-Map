/** A map inside an adventure. `adventureId` points at the owning adventure. */
export type MapDocType = {
  id: string
  adventureId: string
  name: string
  createdAt: string
}
