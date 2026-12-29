import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'

/**
 * An enemy in an adventure. It may belong to one enemy group (`groupId`);
 * without one it is ungrouped.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const enemySchemaLiteral = {
  title: 'enemy',
  version: 0,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    adventureId: { type: 'string', ref: 'adventures', maxLength: 36 },
    name: { type: 'string', maxLength: 200 },
    /** CSS hex colour, e.g. "#3b82f6". */
    color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', maxLength: 7 },
    groupId: { type: 'string', ref: 'enemygroups', maxLength: 36 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'adventureId', 'name', 'color', 'createdAt'],
  indexes: [['adventureId', 'name']],
} as const

const typedSchema = toTypedRxJsonSchema(enemySchemaLiteral)

export type EnemyDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type EnemyCollection = RxCollection<EnemyDocType>

export const enemySchema: RxJsonSchema<EnemyDocType> = typedSchema
