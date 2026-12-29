import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createStore, Provider } from 'jotai'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { routes } from './routes'
import { databaseAtom } from './state/database'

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
  await (await store.get(databaseAtom)).remove()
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
  await db.catalogue.insert({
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
