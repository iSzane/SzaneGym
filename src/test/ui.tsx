// Hilfen für Oberflächentests: echte App (alle Seiten) mit Router im Speicher und frischer Datenbank.
import '@testing-library/jest-dom/vitest'
import { cleanup, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { createMemoryRouter } from 'react-router'
import { RouterProvider } from 'react-router/dom'
import { afterEach } from 'vitest'
import { routes } from '@/app/App'
import { markVersionSeen } from '@/app/whatsNew'
import { useToast } from '@/components/ui/Toast'
import { db } from '@/db/db'
import { ensureSeed } from '@/db/seed'
import { ensureDefaultPlan } from '@/domain/templates'
import { useRestTimer } from '@/features/workout/restTimer'

// jsdom kennt einige Browser-Funktionen nicht
Element.prototype.scrollTo ??= function () {}
Element.prototype.scrollIntoView ??= function () {}
window.scrollTo = () => {}
window.matchMedia ??= ((query: string) => ({ matches: false, media: query, onchange: null, addEventListener() {}, removeEventListener() {}, addListener() {}, removeListener() {}, dispatchEvent: () => false })) as typeof window.matchMedia

afterEach(() => cleanup())

/** Datenbank wie beim ersten App-Start: eingebaute Übungen + Standardplan */
export async function freshApp(): Promise<void> {
  localStorage.clear()
  // Neuerungen gelten als gesehen – sonst läge ihr Fenster über jedem Test mit Trainings
  markVersionSeen()
  useRestTimer.getState().stop()
  useToast.getState().hide()
  // Tabellen leeren statt die Datenbank zu schließen – sonst stören noch laufende Abfragen der vorigen Seite
  await db.transaction('rw', db.tables, async () => {
    await Promise.all(db.tables.map((t) => t.clear()))
  })
  await ensureSeed(db)
  await ensureDefaultPlan(db)
  // Rundgang gilt in den Oberflächentests als gesehen (eigener Test in onboarding.ui.test.tsx)
  await db.settings.put({ key: 'tutorialDone', value: true })
}

/** App auf einer Seite öffnen */
export function renderApp(path = '/') {
  const router = createMemoryRouter(routes, { initialEntries: [path] })
  const user = userEvent.setup()
  render(<RouterProvider router={router} />)
  return { router, user }
}

export { db, screen, waitFor }
