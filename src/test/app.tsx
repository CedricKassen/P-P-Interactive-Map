import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react'
import type userEvent from '@testing-library/user-event'
import { createStore, Provider } from 'jotai'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, beforeEach, expect, vi } from 'vitest'
import { LABEL_OFFSET } from '../components/map/drawMap'
import { routes } from '../routes'
import { databaseAtom } from '../state/database'
import { lastFrame } from './canvas'

/** What the tests of the whole app share: rendering it, and getting to a map. */

type User = ReturnType<typeof userEvent.setup>

let store: ReturnType<typeof createStore>

/** Call once per test file: each test gets its own Jotai store and an empty database. */
export function setupApp() {
  beforeEach(() => {
    store = createStore()
  })

  afterEach(async () => {
    await (await store.get(databaseAtom)).delete()
  })
}

/** The database the rendered app uses. */
export const database = () => store.get(databaseAtom)

export async function renderApp(initialPath = '/') {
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

export async function openNewAdventure(user: User, name: string) {
  await user.type(await screen.findByLabelText('New adventure'), name)
  await user.click(screen.getByRole('button', { name: 'Add adventure' }))
  await user.click(await screen.findByRole('link', { name }))
  await screen.findByRole('heading', { name })
}

/** From the list of adventures to a new map, run as at the table, with the player Aria to place. */
export async function openNewMap(user: User) {
  await openNewAdventure(user, 'Lost Mine')
  await user.type(screen.getByLabelText('New character'), 'Aria')
  await user.click(screen.getByRole('button', { name: 'Add player' }))
  await screen.findByText('Aria')
  await user.type(screen.getByLabelText('New map'), 'Phandalin')
  await user.click(screen.getByRole('button', { name: 'Add map' }))
  await user.click(await screen.findByRole('link', { name: 'Phandalin' }))
  await screen.findByRole('heading', { name: 'Phandalin' })
}

/**
 * The map canvas of the screen that is shown. jsdom has no layout, so the
 * canvas is given a size and a place in the window. Every map screen has a
 * canvas of its own: ask again after going from one to another.
 */
export function getCanvas() {
  const canvas = screen.getByRole('application', { name: 'Map' })
  vi.spyOn(canvas, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 0, 800, 600))
  return canvas
}

/** Where the canvas last painted a token, in canvas pixels (found through its name label). */
export function paintedAt(canvas: HTMLElement, name: string) {
  const label = lastFrame(canvas).find(
    (call) => call.method === 'fillText' && call.args[0] === name,
  )
  if (!label) return null
  const [, x, y] = label.args as [string, number, number]
  return { x, y: Math.round(y - LABEL_OFFSET) }
}

/** Drags a player or enemy from the list beside the map to a position in the window. */
export function dragFromList(name: string, to: { clientX: number; clientY: number }) {
  const item = screen.getByRole('button', { name: `Place ${name} on the map` })
  fireEvent.pointerDown(item, { pointerId: 9, clientX: 900, clientY: 50 })
  fireEvent.pointerMove(item, { pointerId: 9, ...to })
  fireEvent.pointerUp(item, { pointerId: 9, ...to })
}

/** Presses on the canvas, moves through the given window positions and lets go at the last. */
export function dragOnCanvas(canvas: HTMLElement, ...path: [number, number][]) {
  const at = ([clientX, clientY]: [number, number]) => ({ pointerId: 1, clientX, clientY })
  fireEvent.pointerDown(canvas, at(path[0]!))
  for (const position of path.slice(1)) fireEvent.pointerMove(canvas, at(position))
  fireEvent.pointerUp(canvas, at(path.at(-1)!))
}

/** The rectangles of the frame painted last, as [x, y, width, height]. */
export function paintedRects(canvas: HTMLElement) {
  return lastFrame(canvas)
    .filter((call) => call.method === 'rect')
    .map((call) => call.args)
}

/** From a map as run at the table to its editor, through the menu. @returns the editor's canvas. */
export async function openEditor(user: User) {
  await user.click(screen.getByRole('button', { name: 'More' }))
  await user.click(screen.getByRole('menuitem', { name: 'Edit this map' }))
  await screen.findByRole('toolbar', { name: 'Editing tools' })
  return getCanvas()
}

/** From the editor to the map as run at the table. @returns that screen's canvas. */
export async function runSession(user: User) {
  await user.click(screen.getByRole('link', { name: 'Run session' }))
  await screen.findByRole('button', { name: 'More' })
  return getCanvas()
}

export async function useTool(user: User, name: string) {
  const tools = screen.getByRole('toolbar', { name: 'Editing tools' })
  await user.click(within(tools).getByRole('button', { name }))
}
