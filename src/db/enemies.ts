import { enemyTypeNamed } from './catalogue'
import type { AppDatabase } from './database'
import { collect, type Deleted } from './trash'

/**
 * Enemy groups are managed implicitly: they are created when an enemy is moved
 * into a new group and deleted as soon as their last enemy leaves.
 *
 * Each function runs in one transaction; the helpers join the transaction of
 * whoever calls them.
 */

async function deleteGroupIfEmpty(db: AppDatabase, groupId: string | undefined): Promise<void> {
  if (!groupId) return
  const anyMember = await db.enemies.where('groupId').equals(groupId).first()
  if (!anyMember) await db.enemyGroups.delete(groupId)
}

/** Sets or clears an enemy's group, then tidies up the group it left. */
async function setGroup(db: AppDatabase, enemyId: string, groupId: string | undefined) {
  const enemy = await db.enemies.get(enemyId)
  if (!enemy || enemy.groupId === groupId) return

  // Setting a property to undefined deletes it.
  await db.enemies.update(enemyId, { groupId })
  await deleteGroupIfEmpty(db, enemy.groupId)
}

export async function addEnemyToGroup(db: AppDatabase, enemyId: string, groupId: string) {
  await db.transaction('rw', db.enemies, db.enemyGroups, () => setGroup(db, enemyId, groupId))
}

/** Creates a group in the enemy's adventure and moves the enemy into it. */
export async function addEnemyToNewGroup(db: AppDatabase, enemyId: string) {
  await db.transaction('rw', db.enemies, db.enemyGroups, async () => {
    const enemy = await db.enemies.get(enemyId)
    if (!enemy) return

    const groupId = await db.enemyGroups.add({
      id: crypto.randomUUID(),
      adventureId: enemy.adventureId,
      createdAt: new Date().toISOString(),
    })
    await setGroup(db, enemyId, groupId)
  })
}

export async function removeEnemyFromGroup(db: AppDatabase, enemyId: string) {
  await db.transaction('rw', db.enemies, db.enemyGroups, () => setGroup(db, enemyId, undefined))
}

/**
 * Deletes an enemy, takes it off every map, and its group with it if it was the last in it.
 * @returns what was deleted, for `restore`.
 */
export async function deleteEnemy(db: AppDatabase, enemyId: string): Promise<Deleted> {
  return db.transaction('rw', db.enemies, db.enemyGroups, db.placements, async () => {
    const enemy = await db.enemies.get(enemyId)
    if (!enemy) return []

    const placements = db.placements.where('characterId').equals(enemyId)
    const deleted = await collect('placements', placements.toArray())
    await placements.delete()
    await db.enemies.delete(enemyId)
    deleted.push({ table: 'enemies', rows: [enemy] })

    const group = enemy.groupId ? await db.enemyGroups.get(enemy.groupId) : undefined
    await deleteGroupIfEmpty(db, enemy.groupId)
    if (group && !(await db.enemyGroups.get(group.id))) {
      deleted.push({ table: 'enemyGroups', rows: [group] })
    }
    return deleted
  })
}

/**
 * Adds an enemy of a type given by name: the type is taken from the catalogue,
 * or added to it if it is new. One transaction, so there is never a type
 * without its enemy or the other way round.
 */
export async function addEnemy(
  db: AppDatabase,
  enemy: { adventureId: string; name: string; color: string; typeName: string },
): Promise<void> {
  await db.transaction('rw', db.enemies, db.catalogue, async () => {
    const { typeName, ...rest } = enemy
    const typeId = await enemyTypeNamed(db, typeName)
    await db.enemies.add({
      id: crypto.randomUUID(),
      ...rest,
      typeId,
      createdAt: new Date().toISOString(),
    })
  })
}

/** Adds an item, by name, to what an enemy drops when it is killed. Blank names are ignored. */
export async function addEnemyDrop(db: AppDatabase, enemyId: string, name: string) {
  const trimmed = name.trim()
  if (!trimmed) return
  await db.transaction('rw', db.enemies, async () => {
    const enemy = await db.enemies.get(enemyId)
    if (!enemy) return
    const drops = [...(enemy.drops ?? []), { id: crypto.randomUUID(), name: trimmed }]
    await db.enemies.update(enemyId, { drops })
  })
}

export async function removeEnemyDrop(db: AppDatabase, enemyId: string, dropId: string) {
  await db.transaction('rw', db.enemies, async () => {
    const enemy = await db.enemies.get(enemyId)
    if (!enemy?.drops) return
    const drops = enemy.drops.filter((drop) => drop.id !== dropId)
    // Setting a property to undefined deletes it.
    await db.enemies.update(enemyId, { drops: drops.length ? drops : undefined })
  })
}

/** Names a group, or with a blank name lets it go by its number again. */
export async function renameEnemyGroup(db: AppDatabase, groupId: string, name: string) {
  // Setting a property to undefined deletes it.
  await db.enemyGroups.update(groupId, { name: name.trim() || undefined })
}
