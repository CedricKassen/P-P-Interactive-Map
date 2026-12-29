import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/**
 * A player character taking part in an adventure.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const playerSchemaLiteral = {
  title: 'player',
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    adventureId: { type: 'string', ref: 'adventures', maxLength: 36 },
    name: { type: 'string', maxLength: 200 },
    /** CSS hex colour, e.g. "#3b82f6". */
    color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', maxLength: 7 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'adventureId', 'name', 'color', 'createdAt'],
  indexes: [['adventureId', 'name']],
} as const

const typedSchema = toTypedRxJsonSchema(playerSchemaLiteral)

export type PlayerDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type PlayerCollection = RxCollection<PlayerDocType>

export const playerSchema: RxJsonSchema<PlayerDocType> = typedSchema
