import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/**
 * A map inside an adventure. `adventureId` points at the owning adventure.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const mapSchemaLiteral = {
  title: 'map',
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    adventureId: { type: 'string', ref: 'adventures', maxLength: 36 },
    name: { type: 'string', maxLength: 200 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'adventureId', 'name', 'createdAt'],
  // Listing an adventure's maps by name is the common query.
  indexes: [['adventureId', 'name']],
} as const

const typedSchema = toTypedRxJsonSchema(mapSchemaLiteral)

export type MapDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type MapCollection = RxCollection<MapDocType>

export const mapSchema: RxJsonSchema<MapDocType> = typedSchema
