import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/**
 * Example collection. Replace or extend it with the real domain model.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const placeSchemaLiteral = {
  title: 'place',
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

const typedSchema = toTypedRxJsonSchema(placeSchemaLiteral)

export type PlaceDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type PlaceCollection = RxCollection<PlaceDocType>

export const placeSchema: RxJsonSchema<PlaceDocType> = typedSchema
