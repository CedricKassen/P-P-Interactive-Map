/** The top-level dataset: everything else (maps, …) belongs to an adventure. */
export type AdventureDocType = {
  id: string
  name: string
  /** ISO 8601, as are all `createdAt`. */
  createdAt: string
}
