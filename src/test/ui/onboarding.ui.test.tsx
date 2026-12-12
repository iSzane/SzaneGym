// @vitest-environment jsdom
import { within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { getSettings } from '@/db/settings'
import { TUTORIAL_STEPS } from '@/features/onboarding/tutorialSteps'
import { useTutorial } from '@/features/onboarding/tutorialStore'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

const DAY = 86_400_000

beforeEach(async () => {
  await freshApp()
  useTutorial.setState({ open: false, step: 0 })
})

describe('Rundgang', () => {
  it('erscheint beim ersten Start und führt durch alle Seiten bis „Los geht’s“', async () => {
    await db.settings.delete('tutorialDone')
    const { user, router } = renderApp('/')
    await screen.findByRole('dialog', { name: /Rundgang: Willkommen/ })
    await user.click(screen.getByRole('button', { name: 'Rundgang starten' }))
    const seen = new Set<string>()
    for (let i = 1; i < TUTORIAL_STEPS.length - 1; i++) {
      await screen.findByRole('dialog', { name: `Rundgang: ${TUTORIAL_STEPS[i]!.title}` })
      await waitFor(() => expect(router.state.location.pathname).toBe(TUTORIAL_STEPS[i]!.path))
      seen.add(router.state.location.pathname)
      await user.click(screen.getByRole('button', { name: 'Weiter' }))
    }
    expect([...seen].sort()).toEqual(['/', '/history', '/muscles', '/plans', '/progress', '/settings'])
    await user.click(await screen.findByRole('button', { name: 'Los geht’s' }))
    await waitFor(async () => expect((await getSettings(db)).tutorialDone).toBe(true))
    expect(screen.queryByRole('dialog')).toBeNull()
    expect(router.state.location.pathname).toBe('/')
  })

  it('lässt sich überspringen und kommt dann nicht wieder', async () => {
    await db.settings.delete('tutorialDone')
    const { user } = renderApp('/')
    await screen.findByRole('dialog', { name: /Rundgang/ })
    await user.click(screen.getByRole('button', { name: 'Überspringen' }))
    await waitFor(async () => expect((await getSettings(db)).tutorialDone).toBe(true))
    expect(screen.queryByRole('dialog', { name: /Rundgang/ })).toBeNull()
  })

  it('ist in den Einstellungen wiederholbar', async () => {
    const { user, router } = renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Starten' }))
    await screen.findByRole('dialog', { name: /Rundgang: Willkommen/ })
    expect(router.state.location.pathname).toBe('/')
  })
})

describe('Backup-Erinnerung', () => {
  const oldWorkout = () => db.workouts.add({ id: 'alt', name: 'A Tag', notes: '', startedAt: Date.now() - 20 * DAY, endedAt: Date.now() - 20 * DAY + 3_600_000 })

  it('erscheint nach 14 Tagen ohne Sicherung; „Später“ verschiebt sie um 3 Tage', async () => {
    await oldWorkout()
    const { user } = renderApp('/')
    const sheet = await screen.findByRole('dialog', { name: 'Zeit für ein Backup' })
    expect(within(sheet).getByText(/noch nie gesichert/)).toBeTruthy()
    await user.click(within(sheet).getByRole('button', { name: 'Später' }))
    await waitFor(async () => expect((await getSettings(db)).backupReminderSnoozedUntil).toBeGreaterThan(Date.now() + 2 * DAY))
    expect(screen.queryByRole('dialog', { name: 'Zeit für ein Backup' })).toBeNull()
  })

  it('kein Fenster bei frischer Sicherung', async () => {
    await oldWorkout()
    await db.settings.put({ key: 'lastBackupAt', value: Date.now() - 2 * DAY })
    renderApp('/')
    await screen.findByRole('button', { name: 'Training starten' })
    expect(screen.queryByRole('dialog', { name: 'Zeit für ein Backup' })).toBeNull()
  })
})
