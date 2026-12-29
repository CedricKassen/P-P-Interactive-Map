import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/**
 * A group of enemies within an adventure. It has no properties of its own yet:
 * enemies point at it through their `groupId`, and it is deleted once no enemy does.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const enemyGroupSchemaLiteral = {
  title: 'enemyGroup',
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    adventureId: { type: 'string', ref: 'adventures', maxLength: 36 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'adventureId', 'createdAt'],
  indexes: [['adventureId', 'createdAt']],
} as const

const typedSchema = toTypedRxJsonSchema(enemyGroupSchemaLiteral)

export type EnemyGroupDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type EnemyGroupCollection = RxCollection<EnemyGroupDocType>

export const enemyGroupSchema: RxJsonSchema<EnemyGroupDocType> = typedSchema
