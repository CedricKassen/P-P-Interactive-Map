import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/** What a catalogue entry describes. Add a kind here to open a new catalogue section. */
export const CATALOGUE_KINDS = ['enemy', 'item'] as const

export type CatalogueKind = (typeof CATALOGUE_KINDS)[number]

/**
 * An entry of the global catalogue: a type of thing (an enemy type, an item, …)
 * that adventures refer to by id instead of repeating free-form text.
 * The catalogue is shared by all adventures.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const catalogueEntrySchemaLiteral = {
  title: 'catalogueEntry',
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    kind: { type: 'string', enum: CATALOGUE_KINDS, maxLength: 20 },
    name: { type: 'string', maxLength: 200 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'kind', 'name', 'createdAt'],
  indexes: [['kind', 'name']],
} as const

const typedSchema = toTypedRxJsonSchema(catalogueEntrySchemaLiteral)

export type CatalogueEntryDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type CatalogueEntryCollection = RxCollection<CatalogueEntryDocType>

export const catalogueEntrySchema: RxJsonSchema<CatalogueEntryDocType> = typedSchema
