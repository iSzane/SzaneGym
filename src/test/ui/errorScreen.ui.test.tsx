// @vitest-environment jsdom
// Fehlerseite: verständlicher Text, Backup bleibt erreichbar – bei Seitenfehlern und beim Start
import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { ErrorScreen } from '@/app/ErrorScreen'
import { routes } from '@/app/App'
import { getSettings } from '@/db/settings'
import { db, freshApp, screen, waitFor } from '../ui'

beforeEach(freshApp)
afterEach(() => vi.restoreAllMocks())

function Broken(): never {
  throw new Error('Testfehler')
}

it('Fehler auf einer Seite → deutsche Fehlerseite statt der App', async () => {
  vi.spyOn(console, 'error').mockImplementation(() => {})
  const [root] = routes
  const broken = [{ ...root!, children: [{ index: true, element: <Broken /> }] }] as typeof routes
  render(<RouterProvider router={createMemoryRouter(broken)} />)
  expect(await screen.findByText('Da ist etwas schiefgelaufen')).toBeInTheDocument()
  expect(screen.getByText(/Testfehler/)).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Zur Startseite' })).toBeInTheDocument()
})

it('Startfehler: Backup lässt sich trotzdem sichern', async () => {
  vi.stubGlobal('URL', Object.assign(URL, { createObjectURL: vi.fn(() => 'blob:x'), revokeObjectURL: () => {} }))
  Object.defineProperty(navigator, 'canShare', { value: () => false, configurable: true })
  render(<ErrorScreen error={new Error('ConstraintError')} startup />)
  expect(screen.getByText('Die App konnte nicht starten')).toBeInTheDocument()
  await userEvent.setup().click(screen.getByRole('button', { name: 'Backup sichern' }))
  await waitFor(async () => expect((await getSettings(db)).lastBackupAt).toBeTypeOf('number'))
  expect(await screen.findByText('Backup heruntergeladen')).toBeInTheDocument()
})
