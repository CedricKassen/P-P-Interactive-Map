import {
  toTypedRxJsonSchema,
  type ExtractDocumentTypeFromTypedRxJsonSchema,
  type MigrationStrategies,
  type RxCollection,
  type RxJsonSchema,
} from 'rxdb'
import type { CatalogueEntryCollection } from './catalogueEntry'

/**
 * An enemy in an adventure. Its type is an entry of the global catalogue
 * (`typeId`, kind "enemy"). It may belong to one enemy group (`groupId`);
 * without one it is ungrouped.
 * Bump `version` and add a migration strategy whenever the shape changes.
 */
const enemySchemaLiteral = {
  title: 'enemy',
  version: 1,
  primaryKey: 'id',
  type: 'object',
  properties: {
    id: { type: 'string', maxLength: 36 },
    adventureId: { type: 'string', ref: 'adventures', maxLength: 36 },
    name: { type: 'string', maxLength: 200 },
    /** CSS hex colour, e.g. "#3b82f6". */
    color: { type: 'string', pattern: '^#[0-9a-fA-F]{6}$', maxLength: 7 },
    typeId: { type: 'string', ref: 'catalogue', maxLength: 36 },
    groupId: { type: 'string', ref: 'enemygroups', maxLength: 36 },
    createdAt: { type: 'string', format: 'date-time', maxLength: 30 },
  },
  required: ['id', 'adventureId', 'typeId', 'name', 'color', 'createdAt'],
  indexes: [['adventureId', 'name']],
} as const

const typedSchema = toTypedRxJsonSchema(enemySchemaLiteral)

export type EnemyDocType = ExtractDocumentTypeFromTypedRxJsonSchema<typeof typedSchema>
export type EnemyCollection = RxCollection<EnemyDocType>

export const enemySchema: RxJsonSchema<EnemyDocType> = typedSchema

/** The catalogue entry given to enemies that were created before enemies had a type. */
export const LEGACY_ENEMY_TYPE_ID = 'legacy-unknown-enemy-type'

export const enemyMigrationStrategies: MigrationStrategies = {
  // v1 made `typeId` required.
  1: async (enemy, collection) => {
    const { catalogue } = collection.database.collections as unknown as {
      catalogue: CatalogueEntryCollection
    }
    await catalogue.upsert({
      id: LEGACY_ENEMY_TYPE_ID,
      kind: 'enemy',
      name: 'Unknown',
      createdAt: new Date().toISOString(),
    })
    return { ...enemy, typeId: LEGACY_ENEMY_TYPE_ID }
  },
}
