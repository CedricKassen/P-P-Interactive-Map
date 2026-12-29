import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'jotai'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { expect, test, vi } from 'vitest'
import { routes } from './routes'

// The service worker does not exist under jsdom.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    offlineReady: [false, vi.fn()],
    needRefresh: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}))

async function renderApp(initialPath = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [initialPath] })
  // Awaited act: the app suspends while the database opens.
  await act(async () => {
    render(
      // A fresh Provider gives each test its own Jotai store.
      <Provider>
        <RouterProvider router={router} />
      </Provider>,
    )
  })
  return router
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
