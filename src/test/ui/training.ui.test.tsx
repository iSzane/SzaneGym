// @vitest-environment jsdom
// Oberflächentests: die echte App mit allen Seiten, bedient wie am Handy (Tippen auf Knöpfe).
import { within } from '@testing-library/react'
import { beforeEach, describe, expect, it } from 'vitest'
import { addCustomMachine, updateMachine } from '@/db/machines'
import { getSettings, setSetting } from '@/db/settings'
import { getDays, getDayExercises } from '@/db/plans'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

beforeEach(freshApp)

async function startTraining() {
  const app = renderApp('/')
  const start = await screen.findByRole('button', { name: /Training starten/ })
  await waitFor(() => expect(start).toBeEnabled())
  await app.user.click(start)
  await waitFor(() => expect(app.router.state.location.pathname).toBe('/workout'))
  return app
}

describe('Training (Oberfläche)', () => {
  it('starten, Satz abhaken, beenden → gespeichert und in der Historie', async () => {
    const { user, router } = await startTraining()
    await user.click(await screen.findByRole('button', { name: 'Satz 1 erledigt' }))
    expect(await screen.findByRole('button', { name: 'Satz 1 wieder öffnen' })).toHaveAttribute('aria-pressed', 'true')

    await user.click(screen.getByRole('button', { name: 'Training beenden' }))
    const sheet = await screen.findByRole('dialog')
    expect(within(sheet).getByText(/offene Sätze/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Training beenden' }))

    await waitFor(() => expect(router.state.location.pathname).toMatch(/^\/history\//))
    const [workout] = await db.workouts.toArray()
    expect(workout?.endedAt).toBeTruthy()
    const done = await db.workoutSets.filter((s) => !!s.completedAt).toArray()
    expect(done).toHaveLength(1)

    // Detailseite des Trainings, dann Historie: Monat aufklappen → Training ist gelistet
    expect(await screen.findByText('Geschafft! 💪')).toBeInTheDocument()
    await router.navigate('/history')
    await user.click(await screen.findByText(/DEZEMBER|JANUAR|FEBRUAR|MÄRZ|APRIL|MAI|JUNI|JULI|AUGUST|SEPTEMBER|OKTOBER|NOVEMBER/))
    expect(await screen.findByText(workout!.name)).toBeInTheDocument()
  })

  it('Training verwerfen löscht alles', async () => {
    const { user, router } = await startTraining()
    await user.click(await screen.findByRole('button', { name: 'Satz 1 erledigt' }))
    await user.click(screen.getByRole('button', { name: 'Training beenden' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Training verwerfen' }))
    await user.click(within(await screen.findByRole('dialog')).getByRole('button', { name: 'Verwerfen' }))
    await waitFor(() => expect(router.state.location.pathname).toBe('/'))
    expect(await db.workouts.count()).toBe(0)
    expect(await db.workoutSets.count()).toBe(0)
  })

  it('Gerät: + bleibt auf der höchsten Stufe stehen und meldet das', async () => {
    // Erste Gewichtsübung des Standardplans bekommt ein Gerät mit wenigen Stufen
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    const pes = await getDayExercises(day!.id, db)
    const exercises = await db.exercises.bulkGet(pes.map((pe) => pe.exerciseId))
    const idx = exercises.findIndex((e) => e?.equipment === 'machine')
    const machine = await addCustomMachine('Testgerät', 'selectorized', db)
    await updateMachine(machine.id, { weights: [10, 20, 30] }, db)
    await db.planExercises.update(pes[idx]!.id, { machineId: machine.id, startWeight: 30 })
    // +/−-Tasten einblenden (Standard ist Tastatur)
    await setSetting('inputMode', 'both', db)

    const { user } = await startTraining()
    // Übung aufklappen und ersten Satz auswählen
    await user.click(await screen.findByText(exercises[idx]!.name))
    const card = screen.getByText(exercises[idx]!.name).closest('section')!
    await user.click(within(card).getByRole('button', { name: 'Satz 1' }))
    const weight = () => within(card).getAllByRole('textbox', { name: 'Gewicht' })[0]! as HTMLInputElement
    await waitFor(() => expect(weight().value).toBe('30'))

    await user.click(within(card).getByRole('button', { name: 'Gewicht erhöhen' }))
    expect(await screen.findByText('Höchste Stufe des Geräts')).toBeInTheDocument()
    expect(weight().value).toBe('30')

    await user.click(within(card).getByRole('button', { name: 'Gewicht verringern' }))
    await waitFor(() => expect(weight().value).toBe('20'))
  })
})
