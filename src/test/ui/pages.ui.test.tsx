// @vitest-environment jsdom
// Rundgang: jede Seite muss ohne Absturz rendern (React-Router zeigt sonst seine Fehlerseite).
import { within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { getSettings } from '@/db/settings'
import { getDays } from '@/db/plans'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

beforeEach(freshApp)

async function expectRenders(path: string, text: RegExp) {
  const { router } = renderApp(path)
  expect((await screen.findAllByText(text)).length).toBeGreaterThan(0)
  expect(screen.queryByText(/Unexpected Application Error/i)).toBeNull()
  expect(router.state.location.pathname).toBe(path)
}

describe('Alle Seiten rendern', () => {
  const pages: [string, RegExp][] = [
    ['/', /Training starten/],
    ['/history', /Noch keine Trainings/],
    ['/plans', /Pläne/],
    ['/plans/templates', /Vorlage/i],
    ['/exercises', /Übungen/],
    ['/exercises/new', /Übung/],
    ['/machines', /KATALOG/],
    ['/import', /Import/i],
    ['/muscles', /Muskel/],
    ['/progress', /Fortschritt/],
    ['/settings', /Einstellungen/],
    ['/cardio', /Ausdauer/],
  ]
  for (const [path, text] of pages) it(path, () => expectRenders(path, text))

  it('Plan und Trainingstag', async () => {
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    await expectRenders(`/plans/${activePlanId}`, new RegExp(day!.name))
    await expectRenders(`/plans/${activePlanId}/days/${day!.id}`, new RegExp(day!.name))
  })
})

describe('Gerätekatalog (Oberfläche)', () => {
  it('zeigt das Zertifiziert-Häkchen und übernimmt die geprüften Stufen beim Hinzufügen', async () => {
    const { user } = renderApp('/machines')
    const catalog = await screen.findByRole('region', { name: 'Katalog' })
    expect(within(catalog).getAllByLabelText('Zertifiziert: Stufen geprüft').length).toBeGreaterThanOrEqual(16)
    await user.click(within(catalog).getByText('Select Prone Leg Curl'))
    const mine = screen.getByRole('region', { name: 'Meine Geräte' })
    await waitFor(() => expect(within(mine).getByText('Select Prone Leg Curl')).toBeInTheDocument())
    expect(within(mine).getByText(/5–95 kg · 15 Stufen/)).toBeInTheDocument()
    expect(within(mine).getByLabelText('Zertifiziert: Stufen geprüft')).toBeInTheDocument()
  })
})
