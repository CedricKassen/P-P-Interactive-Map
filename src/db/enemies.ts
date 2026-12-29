import type { AppDatabase } from './database'

/**
 * Enemy groups are managed implicitly: they are created when an enemy is moved
 * into a new group and deleted as soon as their last enemy leaves.
 */

async function deleteGroupIfEmpty(db: AppDatabase, groupId: string | undefined): Promise<void> {
  if (!groupId) return
  const anyMember = await db.enemies.findOne({ selector: { groupId } }).exec()
  if (!anyMember) await db.enemyGroups.findOne(groupId).remove()
}

/** Sets or clears an enemy's group, then tidies up the group it left. */
async function setGroup(db: AppDatabase, enemyId: string, groupId: string | undefined) {
  const enemy = await db.enemies.findOne(enemyId).exec()
  if (!enemy || enemy.groupId === groupId) return

  const previousGroupId = enemy.groupId
  await enemy.incrementalModify((data) => {
    if (groupId) data.groupId = groupId
    else delete data.groupId
    return data
  })
  await deleteGroupIfEmpty(db, previousGroupId)
}

export async function addEnemyToGroup(db: AppDatabase, enemyId: string, groupId: string) {
  await setGroup(db, enemyId, groupId)
}

/** Creates a group in the enemy's adventure and moves the enemy into it. */
export async function addEnemyToNewGroup(db: AppDatabase, enemyId: string) {
  const enemy = await db.enemies.findOne(enemyId).exec()
  if (!enemy) return

  // The group is written first, so the enemy never points at a group that does not exist.
  const group = await db.enemyGroups.insert({
    id: crypto.randomUUID(),
    adventureId: enemy.adventureId,
    createdAt: new Date().toISOString(),
  })
  await setGroup(db, enemyId, group.id)
}

export async function removeEnemyFromGroup(db: AppDatabase, enemyId: string) {
  await setGroup(db, enemyId, undefined)
}

export async function deleteEnemy(db: AppDatabase, enemyId: string) {
  const enemy = await db.enemies.findOne(enemyId).exec()
  if (!enemy) return

  await enemy.remove()
  await deleteGroupIfEmpty(db, enemy.groupId)
}
