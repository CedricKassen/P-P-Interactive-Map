/** What a catalogue entry describes. Add a kind here to open a new catalogue section. */
export const CATALOGUE_KINDS = ['enemy', 'item'] as const

export type CatalogueKind = (typeof CATALOGUE_KINDS)[number]

/**
 * An entry of the global catalogue: a type of thing (an enemy type, an item, …)
 * that adventures refer to by id instead of repeating free-form text.
 * The catalogue is shared by all adventures.
 */
export type CatalogueEntryDocType = {
  id: string
  kind: CatalogueKind
  name: string
  createdAt: string
}
