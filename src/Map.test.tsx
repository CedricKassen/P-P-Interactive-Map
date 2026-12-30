import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { TOKEN_RADIUS } from './components/map/drawMap'
import type { DoorDocType } from './db/schemas/connection'
import {
  database,
  dragFromList,
  dragOnCanvas,
  getCanvas,
  openEditor,
  openNewMap,
  paintedAt,
  paintedRects,
  renderApp,
  runSession,
  setupApp,
  useTool,
} from './test/app'
import { lastFrame } from './test/canvas'

setupApp()

type User = ReturnType<typeof userEvent.setup>

/** A new map as run at the table, with the player Aria not on it yet. */
async function openMap(user: User) {
  await renderApp()
  await openNewMap(user)
  return getCanvas()
}

/** The same map in its editor. */
async function openMapEditor(user: User) {
  await openMap(user)
  return openEditor(user)
}

async function storedRooms() {
  const db = await database()
  const rooms = await db.rooms.toCollection().sortBy('createdAt')
  return rooms.map(({ x, y, width, height, floor }) => ({ x, y, width, height, floor }))
}

async function storedPlacements() {
  return (await (await database()).placements.toArray()).map(({ x, y, floor }) => ({ x, y, floor }))
}

const zoomShown = () => within(screen.getByRole('group', { name: 'Zoom' })).getByRole('status')
const tap = (canvas: HTMLElement, x: number, y: number) => dragOnCanvas(canvas, [x, y])
const floorButton = (number: number) =>
  screen.getByRole('button', { name: new RegExp(`^Floor ${number},`) })

test('places a player on a map, moves it by keyboard and by dragging, and takes it off', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)

  // Dropping beside the canvas places nothing.
  dragFromList('Aria', { clientX: 900, clientY: 300 })
  dragFromList('Aria', { clientX: 125, clientY: 80 })
  const token = await within(canvas).findByRole('button', { name: 'Aria' })
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 125, y: 80 })
  // At the table the map has no buttons but the tokens: nothing of the floor plan can be changed.
  expect(within(canvas).getAllByRole('button')).toHaveLength(1)
  expect(screen.queryByRole('toolbar', { name: 'Editing tools' })).not.toBeInTheDocument()

  token.focus()
  await user.keyboard('{ArrowRight}{ArrowDown}')
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toEqual({ x: 175, y: 130 }))

  // Tokens are not elements: the drag has to start where the token is painted.
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 180, clientY: 125 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 240, clientY: 155 })
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 235, y: 160 })
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 240, clientY: 155 })
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ x: 235, y: 160 }]))
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 235, y: 160 })

  // The dragged position does not stick once the token is moved in another way.
  await user.keyboard('{ArrowLeft}')
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toEqual({ x: 185, y: 160 }))

  await user.keyboard('{Delete}')
  await waitFor(() =>
    expect(within(canvas).queryByRole('button', { name: 'Aria' })).not.toBeInTheDocument(),
  )
  expect(paintedAt(canvas, 'Aria')).toBeNull()
})

test('two taps place someone: one in the list, one on the map; or one button, without the map', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)

  await user.click(screen.getByRole('button', { name: 'Place Aria on the map' }))
  expect(screen.getByText('Tap the map to put Aria there')).toBeInTheDocument()
  // Changing one's mind costs nothing.
  await user.click(screen.getByRole('button', { name: 'Cancel' }))
  tap(canvas, 300, 200)
  expect(await storedPlacements()).toEqual([])

  await user.click(screen.getByRole('button', { name: 'Place Aria on the map' }))
  tap(canvas, 310, 215)
  await within(canvas).findByRole('button', { name: 'Aria' })
  expect(await storedPlacements()).toEqual([{ x: 310, y: 215, floor: 0 }])
  expect(screen.queryByText('Tap the map to put Aria there')).not.toBeInTheDocument()

  // Everyone on the map is listed, and no one is offered a second time.
  expect(screen.getByText('Everyone is on this map.')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await user.click(await screen.findByRole('button', { name: 'Place Aria on the map' }))
  await user.click(screen.getByRole('button', { name: 'Put in the middle' }))
  await waitFor(async () =>
    expect(await storedPlacements()).toEqual([{ x: 400, y: 300, floor: 0 }]),
  )
})

test('a tap selects a token; its bar changes its floor or takes it off, and undo brings it back', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)
  dragFromList('Aria', { clientX: 300, clientY: 300 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  expect(screen.queryByRole('toolbar', { name: 'Aria' })).not.toBeInTheDocument()

  // A finger never holds quite still: a few pixels of movement are still a tap, not a move.
  dragOnCanvas(canvas, [300, 300], [303, 302])
  const bar = screen.getByRole('toolbar', { name: 'Aria' })
  expect(await storedPlacements()).toEqual([{ x: 300, y: 300, floor: 0 }])

  await user.click(within(bar).getByRole('button', { name: 'To floor 1' }))
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ floor: 1 }]))
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toBeNull())
  // It is still selected, and says where it went.
  await user.click(within(bar).getByRole('button', { name: 'Show floor 1' }))
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toEqual({ x: 300, y: 300 }))

  await user.click(within(bar).getByRole('button', { name: 'Take off map' }))
  await waitFor(async () => expect(await storedPlacements()).toEqual([]))
  expect(screen.queryByRole('toolbar', { name: 'Aria' })).not.toBeInTheDocument()

  // Undo takes back one thing at a time and says what.
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await screen.findByText('Undone: Aria taken off the map')).toBeInTheDocument()
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ floor: 1 }]))
  await user.keyboard('{Control>}z{/Control}')
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ floor: 0 }]))

  // The floors with something on them are listed. A tap on the background lets go of the token.
  await user.click(await screen.findByRole('button', { name: 'Floor 0, rooms: 0, tokens: 1' }))
  tap(canvas, 300, 300)
  expect(screen.getByRole('toolbar', { name: 'Aria' })).toBeInTheDocument()
  tap(canvas, 600, 500)
  expect(screen.queryByRole('toolbar', { name: 'Aria' })).not.toBeInTheDocument()
})

test('zooms and pans the map without moving or resizing the tokens on it', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)
  dragFromList('Aria', { clientX: 25, clientY: 25 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  const fit = screen.getByRole('button', { name: 'Fit the floor to the screen' })
  expect(zoomShown()).toHaveTextContent('100%')

  await user.click(screen.getByRole('button', { name: 'Zoom in' }))
  expect(zoomShown()).toHaveTextContent('125%')
  await user.click(screen.getByRole('button', { name: 'Zoom out' }))
  expect(zoomShown()).toHaveTextContent('100%')

  fireEvent.wheel(canvas, { deltaY: -400 })
  expect(zoomShown()).toHaveTextContent('182%')

  // Dragging the background (away from any token) pans. Without a layout, fitting is the initial view.
  await user.click(fit)
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 300, clientY: 300 })
  fireEvent.pointerMove(canvas, { pointerId: 1, clientX: 330, clientY: 315 })
  fireEvent.pointerUp(canvas, { pointerId: 1, clientX: 330, clientY: 315 })
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 55, y: 40 })

  // Two fingers moving apart zoom in.
  await user.click(fit)
  fireEvent.pointerDown(canvas, { pointerId: 1, clientX: 100, clientY: 100 })
  fireEvent.pointerDown(canvas, { pointerId: 2, clientX: 200, clientY: 100 })
  fireEvent.pointerMove(canvas, { pointerId: 2, clientX: 300, clientY: 100 })
  fireEvent.pointerUp(canvas, { pointerId: 2 })
  fireEvent.pointerUp(canvas, { pointerId: 1 })
  expect(zoomShown()).toHaveTextContent('200%')

  // The pinch moved the token on screen, but it is painted as large as before…
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: -50, y: -50 })
  const circle = lastFrame(canvas).find((call) => call.method === 'arc')!
  expect(circle.args.slice(0, 3)).toEqual([-50, -50, TOKEN_RADIUS])
  // …and it is still stored at the same place on the map.
  expect(await storedPlacements()).toMatchObject([{ x: 25, y: 25 }])
})

test('a drop lands under the pointer when the map is zoomed', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)
  // Zooms to 125% around the canvas centre (400, 300), which shifts the map by (-100, -75).
  await user.click(screen.getByRole('button', { name: 'Zoom in' }))

  dragFromList('Aria', { clientX: 150, clientY: 300 })

  await within(canvas).findByRole('button', { name: 'Aria' })
  // Painted where it was dropped, and stored at the map position that is shown there.
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 150, y: 300 })
  expect(await storedPlacements()).toMatchObject([{ x: 200, y: 300 }])
})

test('the table view hides the list of players and enemies until it is left again', async () => {
  const user = userEvent.setup()
  await openMap(user)
  expect(screen.getByRole('complementary', { name: 'Players and enemies' })).toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /^Table view/ }))

  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
  expect(screen.queryByRole('button', { name: 'More' })).not.toBeInTheDocument()
  expect(screen.queryByRole('link', { name: 'Lost Mine' })).not.toBeInTheDocument()

  await user.click(screen.getByRole('button', { name: 'Game master view' }))
  expect(screen.getByRole('complementary', { name: 'Players and enemies' })).toBeInTheDocument()
})

test('the table view hides an enemy until a player stands in its room', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)
  const db = await database()
  const { id: mapId, adventureId } = (await db.maps.toCollection().first())!
  const createdAt = new Date().toISOString()
  // A room of four by three cells with a goblin in it, and a door that leads outside.
  const door: DoorDocType = {
    id: 'front',
    adventureId,
    mapId,
    kind: 'door',
    roomId: 'r1',
    side: 'east',
    offset: 1,
    createdAt,
  }
  await db.connections.add(door)
  await db.rooms.add({
    id: 'r1',
    adventureId,
    mapId,
    floor: 0,
    number: 1,
    x: 1,
    y: 1,
    width: 4,
    height: 3,
    createdAt,
  })
  await db.enemies.add({
    id: 'e1',
    adventureId,
    name: 'Goblin',
    color: '#ef4444',
    typeId: 't1',
    createdAt,
  })
  await db.placements.add({
    id: `${mapId}:e1`,
    adventureId,
    mapId,
    kind: 'enemy',
    characterId: 'e1',
    x: 100,
    y: 100,
    floor: 0,
    createdAt,
  })
  // The game master sees everyone. Once the goblin is there, so is the door: Aria can stay outside.
  await within(canvas).findByRole('button', { name: 'Goblin' })
  dragFromList('Aria', { clientX: 500, clientY: 300 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  expect(paintedAt(canvas, 'Goblin')).toEqual({ x: 100, y: 100 })
  expect(floorButton(0)).toHaveAccessibleName('Floor 0, rooms: 1, tokens: 2')

  // The players see the room, but not who is in it: there is nothing to see, grab or count.
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /^Table view/ }))
  expect(within(canvas).queryByRole('button', { name: 'Goblin' })).not.toBeInTheDocument()
  expect(paintedAt(canvas, 'Goblin')).toBeNull()
  expect(paintedAt(canvas, 'Aria')).toEqual({ x: 500, y: 300 })
  expect(paintedRects(canvas)).toContainEqual([50, 50, 200, 150])
  expect(floorButton(0)).toHaveAccessibleName('Floor 0, rooms: 1, tokens: 1')
  dragOnCanvas(canvas, [100, 100], [120, 120], [100, 100])
  expect(await db.placements.get(`${mapId}:e1`)).toMatchObject({ x: 100, y: 100 })

  // Aria walks in, and the goblin is there; she leaves, and it is out of sight again.
  dragOnCanvas(canvas, [500, 300], [300, 200], [200, 150])
  await within(canvas).findByRole('button', { name: 'Goblin' })
  expect(paintedAt(canvas, 'Goblin')).toEqual({ x: 100, y: 100 })
  dragOnCanvas(canvas, [200, 150], [300, 200], [500, 300])
  await waitFor(() => expect(paintedAt(canvas, 'Goblin')).toBeNull())
})

test('sketches rooms with one drag each and connects them with a door, a hallway and stairs', async () => {
  const user = userEvent.setup()
  const table = await openMap(user)
  const db = await database()

  // At the table a drag pans and draws nothing.
  dragOnCanvas(table, [60, 60], [80, 80], [60, 60])
  const canvas = await openEditor(user)

  // On an empty map the room tool is ready. Rooms snap to the 50 pixel grid.
  expect(screen.getByRole('button', { name: 'Room' })).toHaveAttribute('aria-pressed', 'true')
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

  // The tools answer to the number keys as well.
  await user.keyboard('4')
  expect(screen.getByRole('button', { name: 'Hallway' })).toHaveAttribute('aria-pressed', 'true')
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
  // Every room says its number on the map.
  const labels = lastFrame(canvas).filter((call) => call.method === 'fillText')
  expect(labels.map((call) => call.args[0])).toEqual(['1', '2'])
})

test('rooms are selected, moved, resized and deleted with the pointer or the keyboard', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  const db = await database()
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

  // One undo brings back the room and its door.
  await user.keyboard('{Control>}z{/Control}')
  await within(canvas).findByRole('button', { name: 'Room 1' })
  expect(await db.connections.count()).toBe(1)
  // The key presses that resized it are one step, the ones that moved it another.
  await user.keyboard('{Control>}zz{/Control}')
  await waitFor(async () =>
    expect((await storedRooms())[0]).toMatchObject({ x: 3, y: 1, width: 5 }),
  )
  await user.click(screen.getByRole('button', { name: 'Redo' }))
  await waitFor(async () =>
    expect((await storedRooms())[0]).toMatchObject({ x: 2, y: 0, width: 5 }),
  )
})

test('a map can be drawn without pointing at it: rooms, names, doors, stairs and hallways', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  const db = await database()

  // A room of 3 × 3 cells around the middle of the view, which is (400, 300) here.
  await user.click(screen.getByRole('button', { name: 'Add a room in the middle of the view' }))
  await within(canvas).findByRole('button', { name: 'Room 1' })
  expect(await storedRooms()).toEqual([{ x: 7, y: 5, width: 3, height: 3, floor: 0 }])
  await user.click(screen.getByRole('button', { name: 'Add a room in the middle of the view' }))
  const second = await within(canvas).findByRole('button', { name: 'Room 2' })

  // Tab reaches the room; its keys move it clear of the first.
  second.focus()
  await user.keyboard('{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}{ArrowRight}')
  await waitFor(async () => expect((await storedRooms())[1]).toMatchObject({ x: 12, y: 5 }))

  await user.type(screen.getByLabelText('Name, shown on the map'), 'Vault{Enter}')
  await within(canvas).findByRole('button', { name: 'Room 2, Vault' })
  expect(lastFrame(canvas).some((call) => call.args[0] === '2 · Vault')).toBe(true)

  await user.click(screen.getByRole('button', { name: 'Width: one cell more' }))
  await user.click(screen.getByRole('button', { name: 'Door in the North wall' }))
  const addToRoom = screen.getByRole('group', { name: 'Add to this room' })
  await user.click(within(addToRoom).getByRole('button', { name: 'Stairs down' }))
  await user.selectOptions(screen.getByLabelText('Hallway to'), 'Room 1')
  await user.click(screen.getByRole('button', { name: 'Connect' }))
  await within(canvas).findByRole('button', { name: 'Hallway from room 2 to room 1' })

  const [room1, room2] = await db.rooms.toCollection().sortBy('number')
  expect(room2).toMatchObject({ number: 2, name: 'Vault', width: 4 })
  expect(await db.connections.toArray()).toEqual(
    expect.arrayContaining([
      // In the middle of the wall, and of the room.
      expect.objectContaining({ kind: 'door', roomId: room2!.id, side: 'north', offset: 1 }),
      expect.objectContaining({ kind: 'stairs', roomId: room2!.id, x: 1, y: 1, direction: 'down' }),
      // Straight across the gap, through the walls that face each other.
      expect.objectContaining({
        kind: 'hallway',
        roomId: room2!.id,
        x: 0,
        y: 1,
        toRoomId: room1!.id,
        toX: 2,
        toY: 1,
        horizontalFirst: true,
      }),
    ]),
  )

  // A wall of one cell has room for one door. Being refused says why.
  await user.click(screen.getByRole('button', { name: 'Height: one cell less' }))
  await user.click(screen.getByRole('button', { name: 'Height: one cell less' }))
  await waitFor(async () => expect((await storedRooms())[1]).toMatchObject({ height: 1 }))
  await user.click(screen.getByRole('button', { name: 'Door in the West wall' }))
  await waitFor(() =>
    expect(within(canvas).getAllByRole('button', { name: 'Door of room 2' })).toHaveLength(2),
  )
  await user.click(screen.getByRole('button', { name: 'Door in the West wall' }))
  expect(await screen.findByText('That wall has no room for another door.')).toBeInTheDocument()
})

test('a map has floors: stairs join them, and tokens stand on one of them', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  dragOnCanvas(canvas, [60, 60], [230, 190])
  await within(canvas).findByRole('button', { name: 'Room 1' })
  await useTool(user, 'Stairs up')
  dragOnCanvas(canvas, [75, 175])
  await within(canvas).findByRole('button', { name: 'Stairs up from room 1' })

  // One floor up there is no room yet, but the stairs come out there.
  await user.click(screen.getByRole('button', { name: 'Floor above' }))
  expect(floorButton(1)).toHaveAttribute('aria-pressed', 'true')
  expect(floorButton(0)).toHaveAccessibleName('Floor 0, rooms: 1, tokens: 0')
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

  // While editing, tokens are placed too: on the floor that is shown, and freely, not on the grid.
  await useTool(user, 'Actors')
  expect(screen.queryByLabelText('New item')).toBeInTheDocument()
  dragFromList('Aria', { clientX: 137, clientY: 181 })
  const token = await within(canvas).findByRole('button', { name: 'Aria' })
  expect(await storedPlacements()).toEqual([{ x: 137, y: 181, floor: 1 }])

  // Page Down sends it downstairs; from up here it is no longer painted.
  token.focus()
  await user.keyboard('{PageDown}')
  await waitFor(() => expect(paintedAt(canvas, 'Aria')).toBeNull())
  expect(await storedPlacements()).toEqual([{ x: 137, y: 181, floor: 0 }])
  expect(screen.getByText('Floor 0')).toBeInTheDocument()
  expect(floorButton(0)).toHaveAccessibleName('Floor 0, rooms: 1, tokens: 1')

  // At the table the floor that was shown last is shown again, and a tap on stairs follows them.
  const table = await runSession(user)
  expect(floorButton(1)).toHaveAttribute('aria-pressed', 'true')
  tap(table, 75, 175)
  expect(floorButton(0)).toHaveAttribute('aria-pressed', 'true')
  await waitFor(() => expect(paintedAt(table, 'Aria')).toEqual({ x: 137, y: 181 }))
  expect(screen.queryByText('Floor 1')).not.toBeInTheDocument()
  tap(table, 75, 175)
  expect(floorButton(1)).toHaveAttribute('aria-pressed', 'true')
})

test('the select tool moves tokens and rooms; at the table only tokens move', async () => {
  const user = userEvent.setup()
  const table = await openMap(user)
  const db = await database()
  dragFromList('Aria', { clientX: 120, clientY: 120 })
  await within(table).findByRole('button', { name: 'Aria' })

  // The room tool draws straight over a token.
  const canvas = await openEditor(user)
  dragOnCanvas(canvas, [60, 60], [230, 190])
  await within(canvas).findByRole('button', { name: 'Room 1' })
  expect(await storedPlacements()).toMatchObject([{ x: 120, y: 120 }])

  // With the select tool a drag that starts on the token moves the token, any other the room.
  await useTool(user, 'Select')
  dragOnCanvas(canvas, [120, 120], [170, 120])
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ x: 170, y: 120 }]))
  expect((await storedRooms())[0]).toMatchObject({ x: 1, y: 1 })
  dragOnCanvas(canvas, [80, 160], [130, 160])
  await waitFor(async () => expect((await storedRooms())[0]).toMatchObject({ x: 2, y: 1 }))
  expect(await storedPlacements()).toMatchObject([{ x: 170, y: 120 }])

  // Deleting the room leaves the token standing where it is.
  await user.click(screen.getByRole('button', { name: 'Delete Room 1' }))
  await waitFor(async () => expect(await db.rooms.count()).toBe(0))
  expect(await storedPlacements()).toMatchObject([{ x: 170, y: 120 }])

  await useTool(user, 'Room')
  dragOnCanvas(canvas, [300, 300], [400, 420])
  const drawn = [{ x: 6, y: 6, width: 3, height: 3, floor: 0 }]
  await waitFor(async () => expect(await storedRooms()).toEqual(drawn))

  // At the table a drag on the room pans (there and back), and one on the token moves it. The
  // room has no door that leads outside, so a player that is moved ends up inside it.
  const run = await runSession(user)
  dragOnCanvas(run, [310, 310], [360, 340], [310, 310])
  dragOnCanvas(run, [170, 120], [203, 137])
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ x: 300, y: 300 }]))
  expect(paintedAt(run, 'Aria')).toEqual({ x: 300, y: 300 })
  expect(await storedRooms()).toEqual(drawn)
  expect(paintedRects(run)).toContainEqual([300, 300, 150, 150])

  // With a door to the outside, the player goes where it is dragged. Enemies always do.
  const { id: mapId, adventureId } = (await db.maps.toCollection().first())!
  const room = (await db.rooms.toCollection().first())!
  const painted = lastFrame(run).length
  const door: DoorDocType = {
    id: 'front',
    adventureId,
    mapId,
    kind: 'door',
    roomId: room.id,
    side: 'north',
    offset: 0,
    createdAt: room.createdAt,
  }
  await db.connections.add(door)
  // The door is painted once it has arrived from storage, along with where Aria now stands.
  await waitFor(() => expect(lastFrame(run).length).toBeGreaterThan(painted))
  dragOnCanvas(run, [300, 300], [550, 390], [600, 400])
  expect(paintedAt(run, 'Aria')).toEqual({ x: 600, y: 400 })
  await waitFor(async () => expect(await storedPlacements()).toMatchObject([{ x: 600, y: 400 }]))
})

test('what is typed in a field is kept when the map is pressed next, without leaving the field first', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  const db = await database()

  await user.keyboard('7')
  tap(canvas, 300, 200)
  const text = await screen.findByRole('textbox', { name: 'Text' })
  await waitFor(() => expect(text).toHaveFocus())
  await user.type(text, 'Trap here')
  // Straight from the field to the map: the press lets go of the note.
  tap(canvas, 600, 500)
  await waitFor(async () =>
    expect((await db.notes.toArray()).map((note) => note.text)).toContain('Trap here'),
  )
})

test('sticky notes are written, ticked off, hidden and shown again, and never shown at the table', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  const db = await database()
  const note = async () => (await db.notes.toArray())[0]
  /** The texts the canvas painted last. */
  const written = (on: HTMLElement) =>
    lastFrame(on)
      .filter((call) => call.method === 'fillText')
      .map((call) => call.args[0])

  // The note tool sticks a note where the map is tapped, ready to be written on.
  await user.keyboard('7')
  expect(screen.getByRole('button', { name: 'Note' })).toHaveAttribute('aria-pressed', 'true')
  tap(canvas, 300, 200)
  const text = await screen.findByRole('textbox', { name: 'Text' })
  await waitFor(() => expect(text).toHaveFocus())
  // It is three cells by two, around where the map was tapped.
  expect(await note()).toMatchObject({ x: 225, y: 150, width: 150, height: 100, floor: 0 })
  expect(await note()).toMatchObject({ done: false, hidden: false })
  await user.type(text, 'Trap here')
  await user.tab()
  await within(canvas).findByRole('button', { name: 'Note: Trap here' })
  expect(written(canvas)).toContain('Trap here')

  // A tap on a note picks it up instead of sticking another on top; a drag moves it.
  // Like a token, it is let go of by tapping it once more.
  tap(canvas, 310, 210)
  await waitFor(() => expect(screen.queryByRole('textbox', { name: 'Text' })).toBeNull())
  expect(await db.notes.count()).toBe(1)
  await useTool(user, 'Select')
  dragOnCanvas(canvas, [310, 210], [400, 300], [410, 310])
  await waitFor(async () => expect(await note()).toMatchObject({ x: 325, y: 250 }))

  // The selected note is resized by its bottom right corner, or a cell at a time beside the map.
  tap(canvas, 400, 300)
  await screen.findByRole('textbox', { name: 'Text' })
  dragOnCanvas(canvas, [475, 350], [500, 380], [525, 400])
  await waitFor(async () => expect(await note()).toMatchObject({ width: 200, height: 150 }))
  await user.click(screen.getByRole('button', { name: 'Height: one cell less' }))
  await waitFor(async () => expect(await note()).toMatchObject({ width: 200, height: 100 }))
  expect(await note()).toMatchObject({ x: 325, y: 250 })
  // It can be any of a few colours.
  await user.click(screen.getByRole('radio', { name: 'Blue' }))
  await waitFor(async () => expect(await note()).toMatchObject({ color: '#93c5fd' }))
  await waitFor(() => expect(screen.getByRole('radio', { name: 'Blue' })).toBeChecked())

  // A note zooms with the map: at 125% around the canvas centre (400, 300) it is a quarter larger.
  await user.click(screen.getByRole('button', { name: 'Zoom in' }))
  dragOnCanvas(canvas, [556.25, 362.5], [600, 400], [618.75, 425])
  await waitFor(async () => expect(await note()).toMatchObject({ width: 250, height: 150 }))
  await user.click(screen.getByRole('button', { name: 'Zoom out' }))
  await user.click(screen.getByRole('button', { name: 'Height: one cell less' }))
  await waitFor(async () => expect(await note()).toMatchObject({ width: 250, height: 100 }))
  // What is stored is on screen a moment later: the next step waits for that, as a person would.
  const shown = (label: string) => within(screen.getByRole('group', { name: label }))
  await waitFor(() => expect(shown('Height').getByRole('status')).toHaveTextContent(/^2$/))
  const completed = () => screen.getByRole('checkbox', { name: 'Completed' })

  // The box on the note ticks it off, and a second tap opens it again.
  tap(canvas, 341, 334)
  await waitFor(async () => expect(await note()).toMatchObject({ done: true }))
  await waitFor(() => expect(completed()).toBeChecked())
  tap(canvas, 341, 334)
  await waitFor(async () => expect(await note()).toMatchObject({ done: false }))
  await waitFor(() => expect(completed()).not.toBeChecked())

  // Ticked off in the inspector, hidden from the list of notes.
  await user.click(screen.getByRole('checkbox', { name: 'Completed' }))
  await waitFor(async () => expect(await note()).toMatchObject({ done: true }))
  // The list of notes is beside the map with the note tool only.
  expect(screen.queryByText('Open: 0 · Hidden: 0')).not.toBeInTheDocument()
  await useTool(user, 'Note')
  expect(await screen.findByText('Open: 0 · Hidden: 0')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Hide note: Trap here' }))
  await waitFor(() => expect(written(canvas)).not.toContain('Trap here'))
  expect(within(canvas).queryByRole('button', { name: /^Note:/ })).not.toBeInTheDocument()
  expect(await screen.findByText('Open: 0 · Hidden: 1')).toBeInTheDocument()

  // Hiding can be undone like everything else, and the list shows hidden notes again.
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(() => expect(written(canvas)).toContain('Trap here'))
  await user.click(screen.getByRole('button', { name: 'Redo' }))
  await waitFor(() => expect(written(canvas)).not.toContain('Trap here'))
  await user.click(screen.getByRole('button', { name: 'Show all hidden notes' }))
  await waitFor(() => expect(written(canvas)).toContain('Trap here'))

  // Running a session, a tap on a note picks it up: it is ticked off (or reopened) and hidden there.
  const run = await runSession(user)
  await waitFor(() => expect(written(run)).toContain('Trap here'))
  // So does the box on the note itself, without picking the note up.
  tap(run, 341, 334)
  await waitFor(async () => expect(await note()).toMatchObject({ done: false }))
  expect(screen.queryByRole('toolbar', { name: /^Note:/ })).not.toBeInTheDocument()
  tap(run, 400, 300)
  const bar = await screen.findByRole('toolbar', { name: 'Note: Trap here' })
  await user.click(within(bar).getByRole('button', { name: 'Completed' }))
  await waitFor(async () => expect(await note()).toMatchObject({ done: true }))
  // A note is not moved here: a drag that starts on it pans the map (there and back).
  dragOnCanvas(run, [400, 300], [450, 330], [400, 300])
  expect(await note()).toMatchObject({ x: 325, y: 250, width: 250, height: 100 })
  await user.click(within(bar).getByRole('button', { name: 'Hide on the map' }))
  await waitFor(() => expect(written(run)).not.toContain('Trap here'))

  // The list beside the map has the hidden note, and hides or shows all of them at once.
  await user.click(screen.getByRole('button', { name: 'Show note: Trap here' }))
  await waitFor(() => expect(written(run)).toContain('Trap here'))
  await user.click(screen.getByRole('button', { name: 'Hide all notes' }))
  await waitFor(() => expect(written(run)).not.toContain('Trap here'))
  expect(await note()).toMatchObject({ hidden: true })
  await user.click(screen.getByRole('button', { name: 'Show all hidden notes' }))
  await waitFor(() => expect(written(run)).toContain('Trap here'))

  // Notes can also be switched off for this screen, whatever each of them says.
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: 'Notes on the map' }))
  expect(written(run)).not.toContain('Trap here')
  expect(await note()).toMatchObject({ hidden: false })
  await user.click(screen.getByRole('button', { name: 'Switch notes on' }))
  expect(written(run)).toContain('Trap here')

  // The players never see a note, nor anything that says there is one.
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /^Table view/ }))
  expect(written(run)).not.toContain('Trap here')
  expect(within(run).queryByRole('button', { name: /^Note:/ })).not.toBeInTheDocument()
  expect(screen.queryByRole('toolbar', { name: /^Note:/ })).not.toBeInTheDocument()
})

test('items are placed by name or as a copy from the catalogue, anywhere, and hidden at the table like enemies', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)
  const db = await database()
  const { id: mapId, adventureId } = (await db.maps.toCollection().first())!
  // A room of four by three cells without a door: nobody gets out of it.
  await db.rooms.add({
    id: 'r1',
    adventureId,
    mapId,
    floor: 0,
    number: 1,
    x: 1,
    y: 1,
    width: 4,
    height: 3,
    createdAt: new Date().toISOString(),
  })
  await waitFor(() => expect(floorButton(0)).toHaveAccessibleName(/rooms: 1/))

  // From scratch: a name, then a tap on the map. Aria is held back by the walls, the chest is not.
  await user.type(screen.getByLabelText('New item'), 'Chest')
  await user.click(screen.getByRole('button', { name: 'Place' }))
  expect(screen.getByText('Tap the map to put Chest there')).toBeInTheDocument()
  tap(canvas, 500, 300)
  await within(canvas).findByRole('button', { name: 'Chest' })
  expect(paintedAt(canvas, 'Chest')).toEqual({ x: 500, y: 300 })
  expect(await db.items.toArray()).toMatchObject([{ name: 'Chest', mapId }])
  dragFromList('Aria', { clientX: 500, clientY: 300 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  expect(paintedAt(canvas, 'Aria')!.x).toBeLessThan(250)

  // The item that was just placed is selected: one click puts it in the catalogue…
  const bar = screen.getByRole('toolbar', { name: 'Chest' })
  await user.click(within(bar).getByRole('button', { name: 'Add to catalogue' }))
  await within(bar).findByText('In the catalogue')
  expect(await db.catalogue.where('kind').equals('item').toArray()).toMatchObject([
    { name: 'Chest' },
  ])
  // …from where copies of it are placed, here by dragging one into the room.
  dragFromList('Chest', { clientX: 100, clientY: 100 })
  await waitFor(async () => expect(await db.items.count()).toBe(2))
  const inRoom = (await db.placements.toArray()).find((placement) => placement.x === 100)!
  expect(inRoom).toMatchObject({ kind: 'item', y: 100 })
  await db.items.update(inRoom.characterId, { name: 'Key' })
  await within(canvas).findByRole('button', { name: 'Key' })

  // At the table the players see what lies in the room Aria stands in, and not what lies elsewhere.
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /^Table view/ }))
  expect(paintedAt(canvas, 'Key')).toEqual({ x: 100, y: 100 })
  expect(paintedAt(canvas, 'Chest')).toBeNull()
  expect(within(canvas).queryByRole('button', { name: 'Chest' })).not.toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Game master view' }))

  // Picked up, an item stays on the map and says so; that is undone like any change to the map.
  await user.click(screen.getByRole('button', { name: 'Show Chest on the map' }))
  const pickedUp = within(screen.getByRole('toolbar', { name: 'Chest' })).getByRole('button', {
    name: 'Picked up',
  })
  expect(pickedUp).toHaveAttribute('aria-pressed', 'false')
  await user.click(pickedUp)
  expect(
    await within(canvas).findByRole('button', { name: 'Chest, picked up' }),
  ).toBeInTheDocument()
  expect((await db.items.toArray()).filter((item) => item.pickedUp)).toMatchObject([
    { name: 'Chest' },
  ])
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  expect(await within(canvas).findByRole('button', { name: 'Chest' })).toBeInTheDocument()

  // Taken off the map, an item is gone, until that is undone. The catalogue keeps its entry.
  await user.click(screen.getByRole('button', { name: 'Show Chest on the map' }))
  await user.click(
    within(screen.getByRole('toolbar', { name: 'Chest' })).getByRole('button', {
      name: 'Take off map',
    }),
  )
  await waitFor(async () => expect(await db.items.count()).toBe(1))
  await user.click(screen.getByRole('button', { name: 'Undo' }))
  await waitFor(async () => expect(await db.items.count()).toBe(2))
  expect(await db.catalogue.count()).toBe(1)
})

test('the editor renames the selected item', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  const db = await database()

  // Who and what goes on the map is behind a tool of its own.
  expect(screen.queryByLabelText('New item')).not.toBeInTheDocument()
  await useTool(user, 'Actors')
  await user.type(screen.getByLabelText('New item'), 'Potion')
  await user.click(screen.getByRole('button', { name: 'Place' }))
  await user.click(screen.getByRole('button', { name: 'Put in the middle' }))
  await within(canvas).findByRole('button', { name: 'Potion' })

  const name = await screen.findByLabelText('Name')
  await user.clear(name)
  await user.type(name, 'Healing potion{Enter}')
  await within(canvas).findByRole('button', { name: 'Healing potion' })
  expect(await db.items.toArray()).toMatchObject([{ name: 'Healing potion' }])
})

test('a tap on something the current tool has no use for selects it with the select tool', async () => {
  const user = userEvent.setup()
  const canvas = await openMapEditor(user)
  const tools = within(screen.getByRole('toolbar', { name: 'Editing tools' }))
  const pressed = (name: string) =>
    expect(tools.getByRole('button', { name })).toHaveAttribute('aria-pressed', 'true')

  // An empty map starts with the room tool: a drag draws a room, and a tap on it selects it.
  dragOnCanvas(canvas, [60, 60], [130, 130])
  await waitFor(async () => expect(await storedRooms()).toHaveLength(1))
  pressed('Room')
  tap(canvas, 90, 90)
  await screen.findByRole('heading', { name: 'Room 1' })
  pressed('Select')

  // The stairs tool has a use for a tap in a room, and none for one on stairs that are there.
  await useTool(user, 'Stairs up')
  tap(canvas, 90, 90)
  await waitFor(async () => expect(await (await database()).connections.count()).toBe(1))
  pressed('Stairs up')
  tap(canvas, 90, 90)
  await screen.findByRole('heading', { name: 'Stairs up from room 1' })
  pressed('Select')

  // The actor tool leaves the floor plan alone, and a tap beside everything changes nothing.
  await useTool(user, 'Actors')
  tap(canvas, 600, 500)
  pressed('Actors')
  tap(canvas, 120, 120)
  await screen.findByRole('heading', { name: 'Room 1' })
  pressed('Select')
  expect(await storedRooms()).toHaveLength(1)
})

test('during a session the panel beside the map edits the selected player or enemy', async () => {
  const user = userEvent.setup()
  const canvas = await openMap(user)
  const db = await database()
  const { adventureId, id: mapId } = (await db.maps.toArray())[0]!
  const createdAt = new Date().toISOString()
  await db.enemies.add({
    id: 'e1',
    adventureId,
    name: 'Goblin',
    color: '#ef4444',
    typeId: 't1',
    createdAt,
  })
  await db.placements.add({
    id: `${mapId}:e1`,
    adventureId,
    mapId,
    kind: 'enemy',
    characterId: 'e1',
    x: 100,
    y: 100,
    floor: 0,
    createdAt,
  })
  dragFromList('Aria', { clientX: 300, clientY: 300 })
  await within(canvas).findByRole('button', { name: 'Aria' })
  const panel = screen.getByRole('complementary', { name: 'Players and enemies' })

  // Nothing is selected: the panel says what would be shown there.
  expect(
    within(panel).getByText('Select a player, an enemy or an item to edit it.'),
  ).toBeInTheDocument()
  expect(within(panel).queryByRole('region', { name: 'Player' })).not.toBeInTheDocument()
  dragOnCanvas(canvas, [300, 300], [301, 301])
  expect(await within(panel).findByRole('region', { name: 'Player' })).toBeInTheDocument()
  // Like every part of the panel it folds away under its heading, as does the list.
  const fold = within(panel).getByRole('button', { name: /^Player\s*Aria/ })
  await user.click(fold)
  expect(within(panel).queryByLabelText('Life points of Aria')).not.toBeInTheDocument()
  await user.click(fold)
  const list = within(panel).getByRole('button', { name: /^Players and enemies/ })
  await user.click(list)
  expect(screen.queryByRole('button', { name: 'Show Aria on the map' })).not.toBeInTheDocument()
  await user.click(list)
  await user.type(within(panel).getByLabelText('Life points of Aria'), '12{Enter}')
  await user.type(within(panel).getByLabelText('Player of Aria'), 'Tom{Enter}')
  await waitFor(async () =>
    expect(await db.players.toArray()).toMatchObject([{ hp: 12, playerName: 'Tom' }]),
  )

  await user.click(screen.getByRole('button', { name: 'Show Goblin on the map' }))
  expect(await within(panel).findByRole('region', { name: 'Enemy' })).toBeInTheDocument()
  await user.type(within(panel).getByLabelText('Life points of Goblin'), '3{Enter}')
  // What it drops is set up beforehand: here it is read, not changed.
  await db.enemies.update('e1', { drops: [{ id: 'd1', name: 'Gold coins' }] })
  const drops = within(panel).getByRole('group', { name: 'What Goblin drops when killed' })
  expect(await within(drops).findByText('Gold coins')).toBeInTheDocument()
  expect(within(panel).queryByLabelText('Item to drop')).not.toBeInTheDocument()
  expect(within(drops).queryByRole('button')).not.toBeInTheDocument()
  await user.click(within(panel).getByRole('checkbox', { name: 'Goblin was slain' }))
  await waitFor(async () =>
    expect(await db.enemies.toArray()).toMatchObject([
      { hp: 3, slain: true, drops: [{ name: 'Gold coins' }] },
    ]),
  )
  expect(await within(canvas).findByRole('button', { name: 'Goblin, slain' })).toBeInTheDocument()

  // In the table view the lists are gone, but what is selected can still be changed.
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitemcheckbox', { name: /^Table view/ }))
  const selection = screen.getByRole('complementary', { name: 'Selection' })
  expect(screen.queryByRole('button', { name: 'Show Goblin on the map' })).not.toBeInTheDocument()
  const hp = within(selection).getByLabelText('Life points of Goblin')
  await user.clear(hp)
  await user.type(hp, '9{Enter}')
  await waitFor(async () => expect(await db.enemies.toArray()).toMatchObject([{ hp: 9 }]))
  // The players learn what it drops once it is slain, and not before.
  expect(within(selection).getByText('Gold coins')).toBeInTheDocument()
  await user.click(within(selection).getByRole('checkbox', { name: 'Goblin was slain' }))
  await waitFor(() => expect(within(selection).queryByText('Gold coins')).not.toBeInTheDocument())
  await user.click(
    within(screen.getByRole('toolbar', { name: 'Goblin' })).getByRole('button', {
      name: 'Deselect',
    }),
  )
  expect(screen.queryByRole('complementary')).not.toBeInTheDocument()
})
