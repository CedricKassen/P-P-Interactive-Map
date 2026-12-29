import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/**
 * The top-level dataset: everything else (maps, …) belongs to an adventure.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const adventureSchemaLiteral = {
  title: 'adventure',
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    name: { type: 'string', maxLength: 200 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'name', 'createdAt'],
  indexes: ['name'],
} as const

const typedSchema = toTypedRxJsonSchema(adventureSchemaLiteral)

export type AdventureDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type AdventureCollection = RxCollection<AdventureDocType>

export const adventureSchema: RxJsonSchema<AdventureDocType> = typedSchema
