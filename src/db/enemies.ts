import type { AppDatabase } from './database'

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

export async function deleteEnemy(db: AppDatabase, enemyId: string) {
  await db.transaction('rw', db.enemies, db.enemyGroups, db.placements, async () => {
    const enemy = await db.enemies.get(enemyId)
    if (!enemy) return

    await db.placements.where('characterId').equals(enemyId).delete()
    await db.enemies.delete(enemyId)
    await deleteGroupIfEmpty(db, enemy.groupId)
  })
}
