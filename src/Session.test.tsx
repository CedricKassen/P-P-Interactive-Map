import { screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, test } from 'vitest'
import { openNewAdventure, renderApp, setupApp } from './test/app'

setupApp()

test('the dialog offers to share and to join, and takes a whole code only', async () => {
  const user = userEvent.setup()
  await renderApp()
  await user.click(screen.getByRole('button', { name: 'Share' }))
  const dialog = within(screen.getByRole('dialog', { name: 'Play on several devices' }))
  // Nothing to share here: an adventure is.
  expect(dialog.getByText(/Open the adventure you want to share/)).toBeInTheDocument()

  const join = dialog.getByRole('button', { name: 'Join' })
  expect(join).toBeDisabled()
  await user.type(dialog.getByLabelText('Code'), 'abc 12')
  expect(join).toBeDisabled()
  await user.type(dialog.getByLabelText('Code'), '3')
  expect(join).toBeEnabled()

  await user.click(dialog.getByRole('button', { name: 'Close' }))
  expect(screen.queryByRole('dialog')).not.toBeInTheDocument()
})

test('a browser that cannot connect to other devices says so', async () => {
  const user = userEvent.setup()
  await renderApp()
  await openNewAdventure(user, 'Lost Mine')
  await user.click(screen.getByRole('button', { name: 'Share' }))
  // jsdom has no WebRTC.
  await user.click(await screen.findByRole('button', { name: 'Share “Lost Mine”' }))
  expect(await screen.findByRole('alert')).toHaveTextContent(
    'This browser cannot connect to other devices.',
  )
  expect(localStorage.getItem('session')).toBeNull()
})
