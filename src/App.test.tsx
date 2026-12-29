import { act, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { Provider } from 'jotai'
import { expect, test, vi } from 'vitest'
import { App } from './App'

// The service worker does not exist under jsdom.
vi.mock('virtual:pwa-register/react', () => ({
  useRegisterSW: () => ({
    offlineReady: [false, vi.fn()],
    needRefresh: [false, vi.fn()],
    updateServiceWorker: vi.fn(),
  }),
}))

test('adds a place and shows it in the list', async () => {
  const user = userEvent.setup()
  // A fresh Provider gives each test its own Jotai store.
  // Awaited act: the app suspends while the database opens.
  await act(async () => {
    render(
      <Provider>
        <App />
      </Provider>,
    )
  })

  await user.type(await screen.findByLabelText('New place'), 'Neverwinter')
  await user.click(screen.getByRole('button', { name: 'Add' }))

  expect(await screen.findByRole('button', { name: 'Neverwinter' })).toBeInTheDocument()
})
