import { act, fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, test, vi } from 'vitest'
import { addItemToMap } from './db/items'
import {
  database,
  dragFromList,
  getCanvas,
  openNewAdventure,
  openNewMap,
  renderApp,
  setupApp,
} from './test/app'

setupApp()
afterEach(() => vi.unstubAllGlobals())

test('navigates from the adventure list down to a map and back', async () => {
  const user = userEvent.setup()
  const router = await renderApp()

  await user.type(await screen.findByLabelText('New adventure'), 'Lost Mine')
  await user.click(screen.getByRole('button', { name: 'Add adventure' }))
  await user.click(await screen.findByRole('link', { name: 'Lost Mine' }))

  expect(await screen.findByRole('heading', { name: 'Lost Mine' })).toBeInTheDocument()
  const adventurePath = router.state.location.pathname
  expect(adventurePath).toMatch(/^\/[^/]+$/)

  await user.type(screen.getByLabelText('New map'), 'Phandalin')
  await user.click(screen.getByRole('button', { name: 'Add map' }))
  await user.click(await screen.findByRole('link', { name: 'Phandalin' }))

  expect(await screen.findByRole('heading', { name: 'Phandalin' })).toBeInTheDocument()
  expect(router.state.location.pathname).toMatch(new RegExp(`^${adventurePath}/[^/]+$`))

  // The breadcrumbs lead back up.
  await user.click(screen.getByRole('link', { name: 'Lost Mine' }))
  expect(await screen.findByRole('link', { name: 'Phandalin' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe(adventurePath)
})

test('a new device is told what this is and can start with a sample adventure', async () => {
  const user = userEvent.setup()
  await renderApp()

  expect(
    await screen.findByRole('heading', { name: 'Maps and tokens for your game table' }),
  ).toBeInTheDocument()
  expect(screen.getByLabelText('New adventure')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Look around a sample adventure' }))

  // It opens with everything a session needs, so nothing is left to set up.
  expect(
    await screen.findByRole('heading', { name: 'The Sunken Keep (sample)' }),
  ).toBeInTheDocument()
  expect(
    screen.queryByRole('heading', { name: 'Before the first session' }),
  ).not.toBeInTheDocument()
  expect(await screen.findByText('Rooms: 4 · Floors: 2 · Tokens: 4')).toBeInTheDocument()
  const patrol = await screen.findByRole('group', { name: 'Guard patrol' })
  for (const name of ['Goblin 1', 'Goblin 2', 'Goblin 3']) {
    expect(within(patrol).getByText(name)).toBeInTheDocument()
  }

  const db = await database()
  expect(await db.rooms.count()).toBe(4)
  expect((await db.catalogue.toArray()).map((entry) => entry.name)).toEqual(['Goblin'])

  // Its map can be run right away.
  await user.click(
    screen.getByRole('link', { name: 'Run session on Keep, ground floor and cellar' }),
  )
  await screen.findByRole('heading', { name: 'Keep, ground floor and cellar' })
  const canvas = getCanvas()
  expect(await within(canvas).findByRole('button', { name: 'Aria' })).toBeInTheDocument()
})

test('an adventure says what is still missing before a session', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')

  const setup = await screen.findByRole('region', { name: 'Before the first session' })
  const steps = () =>
    within(setup)
      .getAllByRole('listitem')
      .map((step) => step.textContent)
  expect(steps()).toEqual([
    '1Add a map and draw its rooms (to do)',
    '2Add the players (to do)',
    '3Add the enemies they will meet (to do)',
  ])

  await user.type(screen.getByLabelText('New character'), 'Aria')
  await user.click(screen.getByRole('button', { name: 'Add player' }))
  await waitFor(() => expect(steps()[1]).toBe('Add the players (done)'))
})

test('adventures are cards: counted, renamed, continued, and deleted only after a question', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewMap(user)
  // Having run a map, the list of adventures offers to go straight back to it.
  await user.click(screen.getByRole('link', { name: 'Lost Mine' }))
  await user.click(await screen.findByRole('link', { name: 'Adventures' }))

  const card = (await screen.findByRole('link', { name: 'Lost Mine' })).closest('li')!
  expect(within(card).getByText('Maps: 1 · Players: 1 · Enemies: 0')).toBeInTheDocument()
  expect(within(card).getByRole('link', { name: 'Continue: Phandalin' })).toBeInTheDocument()

  await user.click(within(card).getByRole('button', { name: 'More for Lost Mine' }))
  await user.click(screen.getByRole('menuitem', { name: 'Rename' }))
  await user.clear(screen.getByLabelText('Name of Lost Mine'))
  await user.keyboard('Lost Mine of Phandelver{Enter}')
  expect(await screen.findByRole('link', { name: 'Lost Mine of Phandelver' })).toBeInTheDocument()

  // Deleting asks first and says what goes along. Cancelling keeps everything.
  const remove = async () => {
    await user.click(screen.getByRole('button', { name: 'More for Lost Mine of Phandelver' }))
    await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
    return screen.findByRole('dialog', { name: 'Delete “Lost Mine of Phandelver”?' })
  }
  let dialog = await remove()
  expect(dialog).toHaveTextContent('Everything in it goes too: maps: 1, players: 1, enemies: 0.')
  await user.click(within(dialog).getByRole('button', { name: 'Cancel' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
  expect(screen.getByRole('link', { name: 'Lost Mine of Phandelver' })).toBeInTheDocument()

  dialog = await remove()
  await user.click(within(dialog).getByRole('button', { name: 'Delete Lost Mine of Phandelver' }))
  expect(
    await screen.findByRole('heading', { name: 'Maps and tokens for your game table' }),
  ).toBeInTheDocument()
  const db = await database()
  expect(await db.maps.count()).toBe(0)
  expect(await db.players.count()).toBe(0)

  // Undo brings back the adventure and all that was in it.
  expect(screen.getByText('Lost Mine of Phandelver deleted')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByRole('link', { name: 'Lost Mine of Phandelver' })).toBeInTheDocument()
  expect(await screen.findByText('Maps: 1 · Players: 1 · Enemies: 0')).toBeInTheDocument()
})

test('players are added with a colour, renamed and recoloured in place, and deleted with a way back', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const db = await database()

  const players = screen.getByRole('region', { name: 'Players' })
  await user.type(within(players).getByLabelText('New character'), 'Aria')
  fireEvent.change(within(players).getByLabelText('Color'), { target: { value: '#00ff00' } })
  await user.click(within(players).getByRole('button', { name: 'Add player' }))

  const color = await within(players).findByLabelText('Color of Aria')
  expect(color).toHaveValue('#00ff00')
  fireEvent.change(color, { target: { value: '#0000ff' } })
  await waitFor(async () =>
    expect(await db.players.toArray()).toMatchObject([{ color: '#0000ff' }]),
  )

  await user.click(within(players).getByRole('button', { name: 'Rename Aria' }))
  const field = within(players).getByLabelText('Name of Aria')
  // Escape keeps the old name, Enter the new one.
  await user.clear(field)
  await user.keyboard('Nobody{Escape}')
  expect(within(players).getByText('Aria')).toBeInTheDocument()
  await user.click(within(players).getByRole('button', { name: 'Rename Aria' }))
  await user.clear(within(players).getByLabelText('Name of Aria'))
  await user.keyboard('Aria the Bold{Enter}')
  expect(await within(players).findByText('Aria the Bold')).toBeInTheDocument()

  await user.click(within(players).getByRole('button', { name: 'Delete Aria the Bold' }))
  await waitFor(() => expect(within(players).queryByText('Aria the Bold')).not.toBeInTheDocument())
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(await within(players).findByText('Aria the Bold')).toBeInTheDocument()
  expect(await db.players.toArray()).toMatchObject([{ name: 'Aria the Bold', color: '#0000ff' }])
})

test('the type of an enemy is typed where the enemy is added, and never filled in for you', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const db = await database()
  const enemies = screen.getByRole('region', { name: 'Enemies' })
  const add = async (name: string, type: string) => {
    await user.type(within(enemies).getByLabelText('New enemy'), name)
    if (type) await user.type(within(enemies).getByLabelText('Type'), type)
    await user.click(within(enemies).getByRole('button', { name: 'Add enemy' }))
  }

  // Without a type nothing is added, and the form says what is missing.
  await add('Zombie', '')
  expect(await within(enemies).findByRole('alert')).toHaveTextContent('Say what kind of enemy')
  expect(within(enemies).getByLabelText('Type')).toHaveFocus()
  expect(await db.enemies.count()).toBe(0)

  // A type that is new goes into the catalogue along with the enemy.
  await user.keyboard('Undead')
  await user.click(within(enemies).getByRole('button', { name: 'Add enemy' }))
  const zombie = (await within(enemies).findByText('Zombie')).closest('li')!
  expect(within(zombie).getByText('Undead')).toBeInTheDocument()

  // The next enemy starts without a type again; one that exists is reused whatever its capitals.
  expect(within(enemies).getByLabelText('Type')).toHaveValue('')
  await add('Ghoul', 'undead')
  await within(enemies).findByText('Ghoul')
  await add('Wolf', 'Beast')
  await within(enemies).findByText('Wolf')
  const types = await db.catalogue.where('kind').equals('enemy').sortBy('name')
  expect(types.map((type) => type.name)).toEqual(['Beast', 'Undead'])

  // The catalogue lists them. A type that is in use is kept, and says by how many.
  await user.click(screen.getByRole('link', { name: 'Catalogue' }))
  await user.click(await screen.findByRole('button', { name: 'Delete Undead' }))
  expect(
    await screen.findByText(
      '“Undead” is the type of enemies (2) and was kept. Delete those enemies first.',
    ),
  ).toBeInTheDocument()

  // Renaming a type renames it for its enemies.
  await user.click(screen.getByRole('button', { name: 'Rename Undead' }))
  await user.clear(screen.getByLabelText('Name of Undead'))
  await user.keyboard('Restless dead{Enter}')
  await screen.findByText('Restless dead')

  // An item is nobody's type: it is deleted, and can be brought back.
  await user.type(screen.getByLabelText('New item'), 'Rope')
  await user.click(screen.getByRole('button', { name: 'Add item' }))
  await user.click(await screen.findByRole('button', { name: 'Delete Rope' }))
  await waitFor(() => expect(screen.queryByText('Rope')).not.toBeInTheDocument())
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByText('Rope')).toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Adventures' }))
  await user.click(await screen.findByRole('link', { name: 'Lost Mine' }))
  const renamed = (await screen.findByText('Zombie')).closest('li')!
  expect(within(renamed).getByText('Restless dead')).toBeInTheDocument()
})

/** A new adventure with the enemies Goblin and Orc. */
async function openEnemies(user: ReturnType<typeof userEvent.setup>) {
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const enemies = screen.getByRole('region', { name: 'Enemies' })
  for (const name of ['Goblin', 'Orc']) {
    await user.type(within(enemies).getByLabelText('New enemy'), name)
    await user.type(within(enemies).getByLabelText('Type'), 'Humanoid')
    await user.click(within(enemies).getByRole('button', { name: 'Add enemy' }))
    await within(enemies).findByText(name)
  }
  return enemies
}

test('groups enemies through their menu, names the group, and dissolves it when it is empty', async () => {
  const user = userEvent.setup()
  const enemies = await openEnemies(user)
  const zone = (name: string) => within(enemies).findByRole('group', { name })
  const move = async (enemy: string, to: string, role = 'menuitemradio') => {
    await user.click(within(enemies).getByRole('button', { name: `Move ${enemy} to a group` }))
    await user.click(within(enemies).getByRole(role, { name: to }))
  }

  await move('Goblin', 'New group', 'menuitem')
  expect(await within(await zone('Enemy group 1')).findByText('Goblin')).toBeInTheDocument()
  expect(within(await zone('Ungrouped enemies')).getByText('Orc')).toBeInTheDocument()
  expect(await screen.findByText('Goblin is now in Enemy group 1')).toBeInTheDocument()

  // A group goes by its number until it is given a name.
  await user.click(within(enemies).getByRole('button', { name: 'Rename Enemy group 1' }))
  expect(within(enemies).getByLabelText('Name of Enemy group 1')).toHaveValue('')
  await user.keyboard('Ambush{Enter}')
  await zone('Ambush')

  await move('Orc', 'Ambush')
  expect(await within(await zone('Ambush')).findByText('Orc')).toBeInTheDocument()
  expect(await screen.findByText('Orc is now in Ambush')).toBeInTheDocument()

  // Deleting an enemy that is the last of its group, and undoing, brings back both.
  await move('Goblin', 'No group')
  await within(await zone('Ungrouped enemies')).findByText('Goblin')
  await user.click(within(enemies).getByRole('button', { name: 'Delete Orc' }))
  await waitFor(() =>
    expect(within(enemies).queryByRole('group', { name: 'Ambush' })).not.toBeInTheDocument(),
  )
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  expect(await within(await zone('Ambush')).findByText('Orc')).toBeInTheDocument()

  // Moving the last one out dissolves the group.
  await move('Orc', 'No group')
  await waitFor(() =>
    expect(within(enemies).queryByRole('group', { name: 'Ambush' })).not.toBeInTheDocument(),
  )
})

test('enemies are dragged onto groups by their handle, with any kind of pointer', async () => {
  const user = userEvent.setup()
  const enemies = await openEnemies(user)
  const zone = (name: string) => within(enemies).findByRole('group', { name })
  // jsdom has no layout: say what lies under the pointer.
  let under: Element | null = null
  document.elementFromPoint = () => under
  const drag = async (enemy: string, zoneName: string) => {
    const handle = within(enemies).getByTitle(`Drag ${enemy} to a group`)
    fireEvent.pointerDown(handle, { pointerId: 3, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 3, clientX: 40, clientY: 60 })
    under = await zone(zoneName)
    fireEvent.pointerMove(handle, { pointerId: 3, clientX: 40, clientY: 90 })
    expect(under).toHaveAttribute('data-over')
    fireEvent.pointerUp(handle, { pointerId: 3, clientX: 40, clientY: 90 })
    under = null
  }

  try {
    // The place for a new group is there only while something is dragged.
    expect(within(enemies).queryByRole('group', { name: 'New group' })).not.toBeInTheDocument()
    await drag('Goblin', 'New group')
    expect(await within(await zone('Enemy group 1')).findByText('Goblin')).toBeInTheDocument()
    expect(within(enemies).queryByRole('group', { name: 'New group' })).not.toBeInTheDocument()

    await drag('Orc', 'Enemy group 1')
    expect(await within(await zone('Enemy group 1')).findByText('Orc')).toBeInTheDocument()

    await drag('Goblin', 'Ungrouped enemies')
    expect(await within(await zone('Ungrouped enemies')).findByText('Goblin')).toBeInTheDocument()

    // Let go over nothing, nothing happens.
    const handle = within(enemies).getByTitle('Drag Orc to a group')
    fireEvent.pointerDown(handle, { pointerId: 3, clientX: 10, clientY: 10 })
    fireEvent.pointerMove(handle, { pointerId: 3, clientX: 300, clientY: 300 })
    fireEvent.pointerUp(handle, { pointerId: 3, clientX: 300, clientY: 300 })
    expect(within(await zone('Enemy group 1')).getByText('Orc')).toBeInTheDocument()
  } finally {
    // @ts-expect-error jsdom does not have it; leave the document as it was.
    delete document.elementFromPoint
  }
})

test('the adventure overview lists the maps each player and enemy is placed on', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewMap(user)
  await user.click(screen.getByRole('link', { name: 'Lost Mine' }))
  await user.type(await screen.findByLabelText('New enemy'), 'Goblin')
  await user.type(screen.getByLabelText('Type'), 'Humanoid')
  await user.click(screen.getByRole('button', { name: 'Add enemy' }))
  await screen.findByText('Goblin')
  const row = async (name: string) => (await screen.findByText(name)).closest('li')!
  expect(within(await row('Aria')).queryByRole('list')).not.toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Phandalin' }))
  await screen.findByRole('heading', { name: 'Phandalin' })
  const canvas = getCanvas()
  dragFromList('Aria', { clientX: 100, clientY: 100 })
  dragFromList('Goblin', { clientX: 200, clientY: 100 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  await within(canvas).findByRole('button', { name: 'Goblin' })
  await user.click(screen.getByRole('link', { name: 'Lost Mine' }))

  for (const name of ['Aria', 'Goblin']) {
    const placedOn = await within(await row(name)).findByRole('list', { name: 'Placed on maps' })
    expect(within(placedOn).getByRole('link', { name: 'Phandalin' })).toBeInTheDocument()
  }
  expect(screen.getByText('Nothing drawn yet')).toBeInTheDocument()

  // A map with tokens on it is deleted only after a question that says so.
  await user.click(screen.getByRole('button', { name: 'More for Phandalin' }))
  await user.click(screen.getByRole('menuitem', { name: 'Delete' }))
  const dialog = await screen.findByRole('dialog', { name: 'Delete the map “Phandalin”?' })
  expect(dialog).toHaveTextContent('everyone on it is taken off (tokens: 2)')
  await user.click(within(dialog).getByRole('button', { name: 'Delete Phandalin' }))
  for (const name of ['Aria', 'Goblin']) {
    const item = await row(name)
    await waitFor(() => expect(within(item).queryByRole('list')).not.toBeInTheDocument())
  }

  // Undo puts the map back with everyone where they stood.
  await user.click(await screen.findByRole('button', { name: 'Undo' }))
  for (const name of ['Aria', 'Goblin']) {
    const placedOn = await within(await row(name)).findByRole('list', { name: 'Placed on maps' })
    expect(within(placedOn).getByRole('link', { name: 'Phandalin' })).toBeInTheDocument()
  }
})

test('shows "not found" for an adventure that does not exist', async () => {
  await renderApp('/no-such-adventure')

  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
})

test('shows "not found" for a map opened under the wrong adventure', async () => {
  const user = userEvent.setup()
  const router = await renderApp()

  await user.type(await screen.findByLabelText('New adventure'), 'Dragon Heist')
  await user.click(screen.getByRole('button', { name: 'Add adventure' }))
  await user.click(await screen.findByRole('link', { name: 'Dragon Heist' }))
  await user.type(await screen.findByLabelText('New map'), 'Waterdeep')
  await user.click(screen.getByRole('button', { name: 'Add map' }))
  await user.click(await screen.findByRole('link', { name: 'Waterdeep' }))
  await screen.findByRole('heading', { name: 'Waterdeep' })
  const mapId = router.state.location.pathname.split('/')[2]

  await act(() => router.navigate(`/some-other-adventure/${mapId}`))

  expect(await screen.findByRole('heading', { name: 'Page not found' })).toBeInTheDocument()
})

test('switches the interface to German', async () => {
  const user = userEvent.setup()
  await renderApp()

  await user.selectOptions(screen.getByLabelText('Language'), 'de')

  expect(await screen.findByRole('button', { name: 'Abenteuer hinzufügen' })).toBeInTheDocument()
  expect(screen.getByLabelText('Sprache')).toHaveValue('de')
  expect(document.documentElement).toHaveAttribute('lang', 'de')
})

test('the adventure lists the items on its maps: renamed, found and deleted from there', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const items = within(screen.getByRole('region', { name: 'Items' }))
  expect(items.getByText('No items on any map yet.')).toBeInTheDocument()

  const db = await database()
  const { id: adventureId } = (await db.adventures.toCollection().first())!
  const createdAt = new Date().toISOString()
  await db.maps.add({ id: 'm1', adventureId, name: 'Phandalin', createdAt })
  await addItemToMap(db, {
    id: 'i1',
    adventureId,
    mapId: 'm1',
    name: 'Chest',
    at: { x: 10, y: 10 },
    floor: 0,
  })

  // It says which map the item lies on.
  expect(await items.findByText('Chest')).toBeInTheDocument()
  expect(items.getByRole('link', { name: 'Phandalin' })).toBeInTheDocument()

  await user.click(items.getByRole('button', { name: 'Delete Chest' }))
  await waitFor(async () => expect(await db.items.count()).toBe(0))
  expect(await db.placements.count()).toBe(0)
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await items.findByText('Chest')).toBeInTheDocument()
  expect(await db.placements.count()).toBe(1)
})

test('a character has a player and life points, set when it is added or in its row', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const db = await database()

  const players = screen.getByRole('region', { name: 'Players' })
  await user.type(within(players).getByLabelText('New character'), 'Aria')
  await user.type(within(players).getByLabelText('Played by'), 'Tom')
  await user.click(within(players).getByRole('button', { name: 'Add player' }))
  await user.type(within(players).getByLabelText('New character'), 'Borin')
  await user.click(within(players).getByRole('button', { name: 'Add player' }))

  expect(await within(players).findByLabelText('Player of Aria')).toHaveValue('Tom')
  // Nothing is stored for what was left blank.
  const borin = (await db.players.toArray()).find((player) => player.name === 'Borin')
  expect(borin).not.toHaveProperty('playerName')
  expect(borin).not.toHaveProperty('hp')

  await user.type(within(players).getByLabelText('Life points of Aria'), '31{Enter}')
  await user.type(within(players).getByLabelText('Player of Borin'), 'Kim')
  await user.tab()
  await waitFor(async () =>
    expect(await db.players.orderBy('[adventureId+name]').toArray()).toMatchObject([
      { name: 'Aria', playerName: 'Tom', hp: 31 },
      { name: 'Borin', playerName: 'Kim' },
    ]),
  )

  // Emptied, it is not set any more.
  await user.clear(within(players).getByLabelText('Life points of Aria'))
  await user.tab()
  await waitFor(async () => {
    const aria = (await db.players.toArray()).find((player) => player.name === 'Aria')
    expect(aria).not.toHaveProperty('hp')
  })
})

test('an enemy has values and a list of what it drops, new or from the catalogue', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const db = await database()
  await db.catalogue.add({ id: 'c1', kind: 'item', name: 'Rusty key', createdAt: '2026-01-01' })

  const enemies = screen.getByRole('region', { name: 'Enemies' })
  await user.type(within(enemies).getByLabelText('New enemy'), 'Snik')
  await user.type(within(enemies).getByLabelText('Type'), 'Goblin')
  await user.click(within(enemies).getByRole('button', { name: 'Add enemy' }))

  await user.click(await within(enemies).findByText('Values and drops'))
  await user.type(within(enemies).getByLabelText('Life points of Snik'), '7{Enter}')
  await user.type(within(enemies).getByLabelText('Attack value of Snik'), '4{Enter}')
  await user.type(within(enemies).getByLabelText('Spell points of Snik'), '0{Enter}')
  await user.type(within(enemies).getByLabelText('Initiative bonus of Snik'), '-1{Enter}')

  const drops = within(enemies).getByRole('group', { name: 'What Snik drops when killed' })
  const field = within(drops).getByLabelText('Item to drop')
  // The items of the catalogue are suggested.
  expect(field.getAttribute('list')).toBeTruthy()
  expect(
    [...document.querySelectorAll(`#${CSS.escape(field.getAttribute('list')!)} option`)].map(
      (option) => option.getAttribute('value'),
    ),
  ).toEqual(['Rusty key'])
  await user.type(field, 'Rusty key{Enter}')
  await user.type(field, 'Gold coins')
  await user.click(within(drops).getByRole('button', { name: 'Add drop' }))

  expect(await within(drops).findByText('Gold coins')).toBeInTheDocument()
  expect(
    await within(enemies).findByText('LP 7 · AT 4 · SP 0 · INI -1 · Drops: 2'),
  ).toBeInTheDocument()
  expect(await db.enemies.toArray()).toMatchObject([
    {
      hp: 7,
      attack: 4,
      spellPoints: 0,
      initiativeBonus: -1,
      drops: [{ name: 'Rusty key' }, { name: 'Gold coins' }],
    },
  ])
  // A drop that is new stays out of the catalogue, as an item put on a map does.
  expect(await db.catalogue.where('kind').equals('item').count()).toBe(1)

  await user.click(within(drops).getByRole('button', { name: 'Remove Rusty key' }))
  await waitFor(async () =>
    expect((await db.enemies.toArray())[0]!.drops).toMatchObject([{ name: 'Gold coins' }]),
  )
})

test('an enemy is marked as slain in its row, and can be brought back', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  const db = await database()

  const enemies = screen.getByRole('region', { name: 'Enemies' })
  await user.type(within(enemies).getByLabelText('New enemy'), 'Snik')
  await user.type(within(enemies).getByLabelText('Type'), 'Goblin')
  await user.click(within(enemies).getByRole('button', { name: 'Add enemy' }))

  const slain = await within(enemies).findByRole('checkbox', { name: 'Snik was slain' })
  expect(slain).not.toBeChecked()
  await user.click(slain)
  await waitFor(async () => expect(await db.enemies.toArray()).toMatchObject([{ slain: true }]))
  await waitFor(() => expect(slain).toBeChecked())
  await user.click(slain)
  await waitFor(async () => expect(await db.enemies.toArray()).toMatchObject([{ slain: false }]))
})

test('on a phone an adventure is its maps, one at a time, with the rest behind a menu', async () => {
  // jsdom has no layout: every media query is made to match, the one for a phone among them.
  vi.stubGlobal('matchMedia', () => ({
    matches: true,
    addEventListener: () => {},
    removeEventListener: () => {},
  }))
  const user = userEvent.setup()
  const router = await renderApp()
  await user.type(await screen.findByLabelText('New adventure'), 'Lost Mine')
  await user.click(screen.getByRole('button', { name: 'Add adventure' }))
  await user.click(await screen.findByRole('link', { name: 'Lost Mine' }))
  const adventurePath = router.state.location.pathname

  // Nothing but the maps: no players, no enemies, and no map yet either.
  expect(await screen.findByText('No maps yet.')).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Players' })).not.toBeInTheDocument()
  await user.type(screen.getByLabelText('New map'), 'Phandalin')
  await user.click(screen.getByRole('button', { name: 'Add map' }))
  expect(await screen.findByRole('link', { name: 'Run session on Phandalin' })).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Show Phandalin' })).toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Edit map Phandalin' })).not.toBeInTheDocument()

  // The menu of a map leads to its editor, and to everyone of the adventure.
  await user.click(screen.getByRole('button', { name: 'More for Phandalin' }))
  expect(screen.getByRole('menuitem', { name: 'Edit map' })).toHaveAttribute(
    'href',
    `${adventurePath}/${(await (await database()).maps.toArray())[0]!.id}/edit`,
  )
  await user.click(screen.getByRole('menuitem', { name: 'Players, enemies and items' }))
  expect(await screen.findByRole('region', { name: 'Players' })).toBeInTheDocument()
  expect(screen.queryByRole('region', { name: 'Maps' })).not.toBeInTheDocument()

  // From there the bar leads back to the maps, not out of the adventure.
  await user.click(screen.getByRole('link', { name: 'Maps' }))
  expect(await screen.findByRole('link', { name: 'Run session on Phandalin' })).toBeInTheDocument()
  expect(router.state.location.pathname).toBe(adventurePath)
})
