import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createStore, Provider } from 'jotai'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { LABEL_OFFSET, TOKEN_RADIUS } from './components/map/drawMap'
import { routes } from './routes'
import { databaseAtom } from './state/database'
import { lastFrame } from './test/canvas'

// The service worker does not exist under jsdom.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    offlineReady: [false, vi.fn()],
    needRefresh: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}))

// Each test gets its own Jotai store and starts with an empty database.
let store: ReturnType<typeof createStore>

beforeEach(() => {
  store = createStore()
})

afterEach(async () => {
  await (await store.get(databaseAtom)).delete()
})

async function renderApp(initialPath = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] })
  // Awaited act: the app suspends while the database opens.
  await act(async () => {
    render(
      <Provider store={store}>
        <RouterProvider router={router} />
      </Provider>,
    )
  })
  // Interacting while the database is still opening would suspend outside of act.
  await waitFor(() => expect(screen.queryByText('Opening local database…')).not.toBeInTheDocument())
  return router
}

async function openNewAdventure(user: ReturnType<typeof userEvent.setup>, name: string) {
  await user.type(await screen.findByLabelText('New adventure'), name)
  await user.click(screen.getByRole('button', { name: 'Add adventure' }))
  await user.click(await screen.findByRole('link', { name }))
  await screen.findByRole('heading', { name })
}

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

test('adds a player with a name and a color', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')

  const players = screen.getByRole('region', { name: 'Players' })
  await user.type(within(players).getByLabelText('New player'), 'Aria')
  fireEvent.change(within(players).getByLabelText('Color'), { target: { value: '#00ff00' } })
  await user.click(within(players).getByRole('button', { name: 'Add player' }))

  const swatch = (await within(players).findByText('Aria')).previousElementSibling
  expect(swatch).toHaveStyle({ backgroundColor: '#00ff00' })
})

test('an enemy needs a type from the catalogue', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')

  // Without enemy types there is no form, only a pointer to the catalogue.
  expect(screen.queryByLabelText('New enemy')).not.toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: 'Open catalogue' }))

  for (const type of ['Beast', 'Undead']) {
    await user.type(await screen.findByLabelText('New enemy type'), type)
    await user.click(screen.getByRole('button', { name: 'Add enemy type' }))
    await screen.findByText(type)
  }
  await user.type(screen.getByLabelText('New item'), 'Rope')
  await user.click(screen.getByRole('button', { name: 'Add item' }))
  await screen.findByText('Rope')

  await user.click(screen.getByRole('link', { name: 'Adventures' }))
  await user.click(await screen.findByRole('link', { name: 'Lost Mine' }))

  // Only enemy types are offered, not items.
  const typeSelect = await screen.findByLabelText('Type')
  expect(
    within(typeSelect)
      .getAllByRole('option')
      .map((option) => option.textContent),
  ).toEqual(['Beast', 'Undead'])
  await user.type(screen.getByLabelText('New enemy'), 'Zombie')
  await user.selectOptions(typeSelect, 'Undead')
  await user.click(screen.getByRole('button', { name: 'Add enemy' }))

  const zombie = (await screen.findByText('Zombie')).closest('li')!
  expect(within(zombie).getByText('Undead')).toBeInTheDocument()

  // A type that is in use cannot be deleted from the catalogue.
  await user.click(screen.getByRole('link', { name: 'Catalogue' }))
  await user.click(await screen.findByRole('button', { name: 'Delete Undead' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('“Undead” cannot be deleted')
  expect(screen.getByText('Undead')).toBeInTheDocument()
})

test('groups enemies by dragging them onto "New group" and onto existing groups', async () => {
  const user = userEvent.setup()
  const db = await store.get(databaseAtom)
  await db.catalogue.add({
    id: 'type-1',
    kind: 'enemy',
    name: 'Humanoid',
    createdAt: new Date().toISOString(),
  })
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')

  const enemies = screen.getByRole('region', { name: 'Enemies' })
  for (const name of ['Goblin', 'Orc']) {
    await user.type(await within(enemies).findByLabelText('New enemy'), name)
    await user.click(within(enemies).getByRole('button', { name: 'Add enemy' }))
    await within(enemies).findByText(name)
  }
  const zone = (name: string) => within(enemies).findByRole('group', { name })
  const drag = async (enemyName: string, zoneName: string) => {
    const item = within(enemies).getByText(enemyName).closest('li')!
    const dataTransfer = { setData: vi.fn() }
    fireEvent.dragStart(item, { dataTransfer })
    const target = await zone(zoneName)
    fireEvent.dragOver(target, { dataTransfer })
    fireEvent.drop(target, { dataTransfer })
    fireEvent.dragEnd(item, { dataTransfer })
  }

  // The "New group" area only appears while an enemy is being dragged.
  expect(within(enemies).queryByRole('group', { name: 'New group' })).not.toBeInTheDocument()
  await drag('Goblin', 'New group')
  expect(within(enemies).queryByRole('group', { name: 'New group' })).not.toBeInTheDocument()
  expect(await within(await zone('Enemy group 1')).findByText('Goblin')).toBeInTheDocument()
  expect(within(await zone('Ungrouped enemies')).getByText('Orc')).toBeInTheDocument()

  await drag('Orc', 'Enemy group 1')
  expect(await within(await zone('Enemy group 1')).findByText('Orc')).toBeInTheDocument()

  // Dragging both back out dissolves the group.
  await drag('Goblin', 'Ungrouped enemies')
  await within(await zone('Ungrouped enemies')).findByText('Goblin')
  await drag('Orc', 'Ungrouped enemies')
  await within(await zone('Ungrouped enemies')).findByText('Orc')
  await waitFor(() =>
    expect(within(enemies).queryByRole('group', { name: 'Enemy group 1' })).not.toBeInTheDocument(),
  )
})

/** Opens a new adventure with one player and one map, and returns on the map page. */
async function openNewMap(user: ReturnType<typeof userEvent.setup>) {
  await openNewAdventure(user, 'Lost Mine')
  await user.type(screen.getByLabelText('New player'), 'Aria')
  await user.click(screen.getByRole('button', { name: 'Add player' }))
  await screen.findByText('Aria')
  await user.type(screen.getByLabelText('New map'), 'Phandalin')
  await user.click(screen.getByRole('button', { name: 'Add map' }))
  await user.click(await screen.findByRole('link', { name: 'Phandalin' }))
  await screen.findByRole('heading', { name: 'Phandalin' })
}

/** Where the canvas last painted a token, in canvas pixels (found through its name label). */
function paintedAt(canvas: HTMLElement, name: string) {
  const label = lastFrame(canvas).find(
    (call) => call.method === 'fillText' && call.args[0] === name,
  )
  if (!label) return null
  const [, x, y] = label.args as [string, number, number]
  return { x, y: Math.round(y - LABEL_OFFSET) }
}

/** jsdom has no layout, so the canvas is given a size and a place in the window. */
function getCanvas() {
  const canvas = screen.getByRole('application', { name: 'Map' })
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  return canvas
}

/** Drags a player or enemy from the list beside the map to a position in the window. */
function dragFromList(name: string, to: { clientX: number; clientY: number }) {
  const list = screen.getByRole('complementary', { name: 'Players and enemies' })
  const item = within(list).getByText(name).closest('li')!
  fireEvent.pointerDown(item, { pointerId: 9, clientX: 900, clientY: 50 })
  fireEvent.pointerMove(item, { pointerId: 9, ...to })
  fireEvent.pointerUp(item, { pointerId: 9, ...to })
}

test('places a player on a map, moves it by keyboard and by dragging, and removes it', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()

  // Dropping beside the canvas places nothing.
  dragFromList('Aria', { clientX: 900, clientY: 300 })
  dragFromList('Aria', { clientX: 125, clientY: 80 })
  const token = await within(canvas).findByRole('button', { name: 'Aria' })
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 125, y: 80 })
  expect(within(canvas).getAllByRole('button')).toHaveLength(1)

  token.focus()
  await user.keyboard('{ArrowRight}{ArrowDown}')
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toEqual({ x: 175, y: 130 }))

  // Tokens are not elements: the drag has to start where the token is painted.
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 180, clientY: 125 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 240, clientY: 155 })
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 235, y: 160 })
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 240, clientY: 155 })
  const db = await store.get(databaseAtom)
  await waitFor(async () =>
    expect((await db.placements.toArray()).map((p) => [p.x, p.y])).toEqual([[235, 160]]),
  )
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 235, y: 160 })

  // The dragged position does not stick once the token is moved in another way.
  await user.keyboard('{ArrowLeft}')
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toEqual({ x: 185, y: 160 }))

  await user.click(screen.getByRole('button', { name: 'Remove Aria from the map' }))
  await waitFor(() =>
    expect(within(canvas).queryByRole('button', { name: 'Aria' })).not.toBeInTheDocument(),
  )
  expect(paintedAt(canvas, 'Aria')).toBeNull()
})

test('removes a token by dragging it into the trash area that appears during a drag', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  dragFromList('Aria', { clientX: 300, clientY: 300 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  const trashText = 'Drop here to remove from the map'
  expect(screen.queryByText(trashText)).not.toBeInTheDocument()

  // Panning the background does not bring up the trash.
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 600, clientY: 500 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 610, clientY: 500 })
  expect(screen.queryByText(trashText)).not.toBeInTheDocument()
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 600, clientY: 500 })
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 600, clientY: 500 })

  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 300, clientY: 300 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 320, clientY: 200 })
  const trash = screen.getByText(trashText)
  vi.spyOn(trash, 'getBoundingClientRect').mockReturnValue(new DOMRect(300, 10, 200, 50))
  expect(trash).not.toHaveAttribute('data-over')

  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 400, clientY: 30 })
  expect(trash).toHaveAttribute('data-over')
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 400, clientY: 30 })

  await waitFor(() =>
    expect(within(canvas).queryByRole('button', { name: 'Aria' })).not.toBeInTheDocument(),
  )
  expect(screen.queryByText(trashText)).not.toBeInTheDocument()
  const db = await store.get(databaseAtom)
  expect(await db.placements.toArray()).toEqual([])
  // The player itself is untouched and can be placed again.
  dragFromList('Aria', { clientX: 100, clientY: 100 })
  await within(canvas).findByRole('button', { name: 'Aria' })
})

test('zooms and pans the map without moving or resizing the tokens on it', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  dragFromList('Aria', { clientX: 25, clientY: 25 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  const reset = screen.getByRole('button', { name: 'Reset view' })
  expect(reset).toHaveTextContent('100%')

  await user.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(reset).toHaveTextContent('125%')
  await user.click(screen.getByRole('button', { name: 'Zoom out' }))
  expect(reset).toHaveTextContent('100%')

  fireEvent.wheel(canvas, { deltaY: -400 })
  expect(reset).toHaveTextContent('182%')

  // Dragging the background (away from any token) pans.
  await user.click(reset)
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 300, clientY: 300 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 330, clientY: 315 })
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 330, clientY: 315 })
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 55, y: 40 })

  // Two fingers moving apart zoom in.
  await user.click(reset)
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 })
  fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 200, clientY: 100 })
  fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 300, clientY: 100 })
  fireEvent.pointerUp(canvas, { pointerId: 2 })
  fireEvent.pointerUp(canvas, { pointerId: 1 })
  expect(reset).toHaveTextContent('200%')

  // The pinch moved the token on screen, but it is painted as large as before…
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: -50, y: -50 })
  const circle = lastFrame(canvas).find((call) => call.method === 'arc')!
  expect(circle.args.slice(0, 3)).toEqual([-50, -50, TOKEN_RADIUS])
  // …and it is still stored at the same place on the map.
  const db = await store.get(databaseAtom)
  expect((await db.placements.toArray()).map((p) => [p.x, p.y])).toEqual([[25, 25]])
})

test('a drop lands under the pointer when the map is zoomed', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  // Zooms to 125% around the canvas centre (400, 300), which shifts the map by (-100, -75).
  await user.click(screen.getByRole('button', { name: 'Zoom in' }))

  dragFromList('Aria', { clientX: 150, clientY: 300 })

  await within(canvas).findByRole('button', { name: 'Aria' })
  // Painted where it was dropped, and stored at the map position that is shown there.
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 150, y: 300 })
  const db = await store.get(databaseAtom)
  expect((await db.placements.toArray()).map((p) => [p.x, p.y])).toEqual([[200, 300]])
})

test('the adventure overview lists the maps each player and enemy is placed on', async () => {
  const user = userEvent.setup()
  const db = await store.get(databaseAtom)
  await db.catalogue.add({
    id: 'type-1',
    kind: 'enemy',
    name: 'Humanoid',
    createdAt: new Date().toISOString(),
  })
  await openNewMapAfterRender(user)
  await user.click(screen.getByRole('link', { name: 'Lost Mine' }))
  await user.type(await screen.findByLabelText('New enemy'), 'Goblin')
  await user.click(screen.getByRole('button', { name: 'Add enemy' }))
  await screen.findByText('Goblin')
  const row = async (name: string) => (await screen.findByText(name)).closest('li')!
  expect(within(await row('Aria')).queryByRole('list')).not.toBeInTheDocument()

  await user.click(screen.getByRole('link', { name: 'Phandalin' }))
  await screen.findByRole('heading', { name: 'Phandalin' })
  getCanvas()
  dragFromList('Aria', { clientX: 100, clientY: 100 })
  dragFromList('Goblin', { clientX: 200, clientY: 100 })
  await screen.findByRole('button', { name: 'Remove Aria from the map' })
  await screen.findByRole('button', { name: 'Remove Goblin from the map' })
  await user.click(screen.getByRole('link', { name: 'Lost Mine' }))

  for (const name of ['Aria', 'Goblin']) {
    const placedOn = await within(await row(name)).findByRole('list', { name: 'Placed on maps' })
    expect(within(placedOn).getByRole('link', { name: 'Phandalin' })).toBeInTheDocument()
  }

  // Deleting the map empties the lists again.
  await user.click(screen.getByRole('button', { name: 'Delete Phandalin' }))
  for (const name of ['Aria', 'Goblin']) {
    const item = await row(name)
    await waitFor(() => expect(within(item).queryByRole('list')).not.toBeInTheDocument())
  }
})

async function openNewMapAfterRender(user: ReturnType<typeof userEvent.setup>) {
  await renderApp()
  await openNewMap(user)
}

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

/** Presses on the canvas, moves through the given window positions and lets go at the last. */
function dragOnCanvas(canvas: HTMLElement, ...path: [number, number][]) {
  const at = ([clientX, clientY]: [number, number]) => ({ pointerId: 1, clientX, clientY })
  fireEvent.pointerDown(canvas, at(path[0]!))
  for (const position of path.slice(1)) fireEvent.pointerMove(canvas, at(position))
  fireEvent.pointerUp(canvas, at(path.at(-1)!))
}

/** The rectangles of the frame painted last, as [x, y, width, height]. */
function paintedRects(canvas: HTMLElement) {
  return lastFrame(canvas)
    .filter((call) => call.method === 'rect')
    .map((call) => call.args)
}

async function storedRooms() {
  const db = await store.get(databaseAtom)
  const rooms = await db.rooms.toCollection().sortBy('createdAt')
  return rooms.map(({ x, y, width, height, floor }) => ({ x, y, width, height, floor }))
}

async function useTool(user: ReturnType<typeof userEvent.setup>, name: string) {
  const tools = screen.getByRole('toolbar', { name: 'Editing tools' })
  await user.click(within(tools).getByRole('button', { name }))
}

test('sketches rooms with one drag each and connects them with a door, a hallway and stairs', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  const db = await store.get(databaseAtom)

  // Outside edit mode a drag pans and draws nothing.
  dragOnCanvas(canvas, [60, 60], [80, 80], [60, 60])
  await user.click(screen.getByRole('button', { name: 'Edit map' }))

  // The room tool is ready as soon as editing starts. Rooms snap to the 50 pixel grid.
  dragOnCanvas(canvas, [60, 60], [150, 100], [230, 190])
  expect(paintedRects(canvas)).toContainEqual([50, 50, 200, 150])
  await within(canvas).findByRole('button', { name: 'Room 1' })
  dragOnCanvas(canvas, [440, 140], [360, 60])
  await within(canvas).findByRole('button', { name: 'Room 2' })
  expect(await storedRooms()).toEqual([
    { x: 1, y: 1, width: 4, height: 3, floor: 0 },
    { x: 7, y: 1, width: 2, height: 2, floor: 0 },
  ])
  // A click without a drag is not a room.
  dragOnCanvas(canvas, [600, 400])

  await useTool(user, 'Hallway')
  dragOnCanvas(canvas, [225, 125], [275, 125], [375, 75])
  await within(canvas).findByRole('button', { name: 'Hallway from room 1 to room 2' })

  await useTool(user, 'Door')
  dragOnCanvas(canvas, [125, 55])
  await within(canvas).findByRole('button', { name: 'Door of room 1' })

  await useTool(user, 'Stairs up')
  dragOnCanvas(canvas, [75, 175])
  await within(canvas).findByRole('button', { name: 'Stairs up from room 1' })

  expect(await storedRooms()).toHaveLength(2)
  const [room1, room2] = await db.rooms.toCollection().sortBy('createdAt')
  const connections = await db.connections.toArray()
  expect(connections).toEqual(
    expect.arrayContaining([
      expect.objectContaining({ kind: 'door', roomId: room1!.id, side: 'north', offset: 1 }),
      expect.objectContaining({ kind: 'stairs', roomId: room1!.id, x: 0, y: 2, direction: 'up' }),
      expect.objectContaining({
        kind: 'hallway',
        roomId: room1!.id,
        x: 3,
        y: 1,
        toRoomId: room2!.id,
        toX: 0,
        toY: 0,
        horizontalFirst: true,
      }),
    ]),
  )
  expect(connections).toHaveLength(3)
  // The hallway is painted as floor like the rooms: one run each side of its corner.
  expect(paintedRects(canvas)).toEqual(
    expect.arrayContaining([
      [200, 100, 200, 50],
      [350, 50, 50, 100],
    ]),
  )
})

test('rooms are selected, moved, resized and deleted with the pointer or the keyboard', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  const db = await store.get(databaseAtom)
  await user.click(screen.getByRole('button', { name: 'Edit map' }))
  dragOnCanvas(canvas, [60, 60], [230, 190])
  const room = await within(canvas).findByRole('button', { name: 'Room 1' })
  await useTool(user, 'Door')
  dragOnCanvas(canvas, [125, 55])
  await within(canvas).findByRole('button', { name: 'Door of room 1' })

  // Pressing on the room selects it; dragging moves it, a cell at a time.
  await useTool(user, 'Select')
  dragOnCanvas(canvas, [100, 100], [165, 130], [210, 100])
  expect(room).toHaveFocus()
  await waitFor(async () =>
    expect(await storedRooms()).toEqual([{ x: 3, y: 1, width: 4, height: 3, floor: 0 }]),
  )
  // The door came along: it is painted in the room's wall, not where it was put.
  expect(lastFrame(canvas).filter((call) => call.method === 'fillRect')).toContainEqual({
    method: 'fillRect',
    args: [210, 45, 30, 10],
  })

  // Its right wall, dragged a cell and a bit to the right.
  dragOnCanvas(canvas, [350, 125], [410, 125])
  await waitFor(async () => expect((await storedRooms())[0]).toMatchObject({ x: 3, width: 5 }))

  await user.keyboard('{ArrowLeft}{ArrowUp}{Shift>}{ArrowDown}{ArrowLeft}{/Shift}')
  await waitFor(async () =>
    expect(await storedRooms()).toEqual([{ x: 2, y: 0, width: 4, height: 4, floor: 0 }]),
  )

  // Deleting the room takes its door along. Other buttons would do it too.
  expect(screen.getByRole('button', { name: 'Delete Room 1' })).toBeInTheDocument()
  await user.keyboard('{Delete}')
  await waitFor(() => expect(within(canvas).queryAllByRole('button')).toHaveLength(0))
  expect(await db.rooms.count()).toBe(0)
  expect(await db.connections.count()).toBe(0)
  expect(screen.queryByRole('button', { name: /^Delete/ })).not.toBeInTheDocument()
})

test('a map has floors: stairs join them, and tokens stand on one of them', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  const db = await store.get(databaseAtom)
  await user.click(screen.getByRole('button', { name: 'Edit map' }))
  dragOnCanvas(canvas, [60, 60], [230, 190])
  await within(canvas).findByRole('button', { name: 'Room 1' })
  await useTool(user, 'Stairs up')
  dragOnCanvas(canvas, [75, 175])
  await within(canvas).findByRole('button', { name: 'Stairs up from room 1' })

  // One floor up there is no room yet, but the stairs come out there.
  await user.click(screen.getByRole('button', { name: 'Show the floor above' }))
  expect(screen.getByRole('group', { name: 'Floor' })).toHaveTextContent('Floor 1')
  expect(
    within(canvas)
      .getAllByRole('button')
      .map((b) => b.getAttribute('aria-label')),
  ).toEqual(['Stairs up from room 1'])
  await useTool(user, 'Room')
  dragOnCanvas(canvas, [60, 160], [130, 230])
  await waitFor(async () =>
    expect(await storedRooms()).toContainEqual({ x: 1, y: 3, width: 2, height: 2, floor: 1 }),
  )

  // A token is placed on the floor that is shown, freely: it does not snap to the grid.
  await user.click(screen.getByRole('button', { name: 'Edit map' }))
  dragFromList('Aria', { clientX: 137, clientY: 181 })
  const token = await within(canvas).findByRole('button', { name: 'Aria' })
  expect(await db.placements.toArray()).toMatchObject([{ x: 137, y: 181, floor: 1 }])

  // Page Down sends it downstairs; from up here it is no longer painted.
  token.focus()
  await user.keyboard('{PageDown}')
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toBeNull())
  expect(await db.placements.toArray()).toMatchObject([{ x: 137, y: 181, floor: 0 }])
  const list = screen.getByRole('complementary', { name: 'Players and enemies' })
  expect(within(list).getByText('Floor 0')).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Show the floor below' }))
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toEqual({ x: 137, y: 181 }))
  expect(within(list).queryByText('Floor 0')).not.toBeInTheDocument()

  // Dragged onto the area that appears, it goes back up and keeps its place.
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 137, clientY: 181 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 300, clientY: 100 })
  const up = screen.getByText(/move up a floor/)
  vi.spyOn(up, 'getBoundingClientRect').mockReturnValue(new DOMRect(500, 10, 200, 50))
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 600, clientY: 30 })
  expect(up).toHaveAttribute('data-over')
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 600, clientY: 30 })
  await waitFor(async () =>
    expect(await db.placements.toArray()).toMatchObject([{ x: 137, y: 181, floor: 1 }]),
  )
})

test('editing leaves tokens alone, and playing leaves the rooms alone', async () => {
  const user = userEvent.setup()
  await openNewMapAfterRender(user)
  const canvas = getCanvas()
  const db = await store.get(databaseAtom)
  dragFromList('Aria', { clientX: 120, clientY: 120 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  await user.click(screen.getByRole('button', { name: 'Edit map' }))
  dragOnCanvas(canvas, [60, 60], [230, 190])
  await within(canvas).findByRole('button', { name: 'Room 1' })

  // In edit mode a drag that starts on the token moves the room under it.
  await useTool(user, 'Select')
  dragOnCanvas(canvas, [120, 120], [170, 120])
  await waitFor(async () => expect((await storedRooms())[0]).toMatchObject({ x: 2, y: 1 }))
  expect(await db.placements.toArray()).toMatchObject([{ x: 120, y: 120 }])

  // Deleting the room leaves the token standing where it is.
  await user.click(screen.getByRole('button', { name: 'Delete Room 1' }))
  await waitFor(async () => expect(await db.rooms.count()).toBe(0))
  expect(await db.placements.toArray()).toMatchObject([{ x: 120, y: 120 }])

  await useTool(user, 'Room')
  dragOnCanvas(canvas, [300, 300], [400, 420])
  const drawn = [{ x: 6, y: 6, width: 3, height: 3, floor: 0 }]
  await waitFor(async () => expect(await storedRooms()).toEqual(drawn))

  // Back in play mode a drag on the room pans (there and back), and one on the token moves it.
  await user.click(screen.getByRole('button', { name: 'Edit map' }))
  dragOnCanvas(canvas, [310, 310], [360, 340], [310, 310])
  dragOnCanvas(canvas, [120, 120], [153, 137])
  await waitFor(async () =>
    expect(await db.placements.toArray()).toMatchObject([{ x: 153, y: 137 }]),
  )
  expect(await storedRooms()).toEqual(drawn)
  expect(paintedRects(canvas)).toContainEqual([300, 300, 150, 150])
})
