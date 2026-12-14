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

  it('jeder Satz merkt sich seine eigene Eingabe, auch beim Wechsel zu einem anderen Satz', async () => {
    const { user } = await startTraining()
    const setWeight = async (v: string) => {
      const input = await screen.findByRole('textbox', { name: 'Gewicht' })
      await user.click(input)
      await user.keyboard(v)
    }
    // Satz 1 ist offen: 20 eintragen, dann Satz 2 öffnen und 18 eintragen
    await setWeight('20')
    await user.click(screen.getByRole('button', { name: 'Satz 2' }))
    await setWeight('18')
    // zurück zu Satz 1: die 20 steht noch da
    await user.click(screen.getByRole('button', { name: 'Satz 1' }))
    expect(await screen.findByRole('textbox', { name: 'Gewicht' })).toHaveValue('20')
    // Satz 2 zeigt seine Eingabe blass in der Zeile
    expect(await screen.findByLabelText('Eingetragen, noch nicht abgehakt')).toHaveTextContent('18')

    // Satz 2 öffnen, dann Satz 1 direkt in der Zeile abhaken → gespeichert mit 20, Satz 2 behält 18
    await user.click(screen.getByRole('button', { name: 'Satz 2' }))
    await user.click(screen.getByRole('button', { name: 'Satz 1 erledigt' }))
    await waitFor(async () => expect((await db.workoutSets.filter((x) => !!x.completedAt).toArray()).map((x) => x.actualWeight)).toEqual([20]))
    expect(await screen.findByRole('textbox', { name: 'Gewicht' })).toHaveValue('18')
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

  it('letzter Satz der letzten Übung abgehakt → fragt: beenden oder weiter trainieren', async () => {
    // Trainingstag auf eine Übung mit 2 Sätzen kürzen
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    const [first, ...rest] = await getDayExercises(day!.id, db)
    await db.planExercises.bulkDelete(rest.map((pe) => pe.id))
    await db.planExercises.update(first!.id, { sets: 2, setPlans: undefined })

    const { user } = await startTraining()
    await user.click(await screen.findByRole('button', { name: 'Satz 1 erledigt' }))
    // Nach dem ersten Satz noch keine Frage
    await new Promise((r) => setTimeout(r, 600))
    expect(screen.queryByRole('dialog')).toBeNull()

    await user.click(await screen.findByRole('button', { name: 'Satz 2 erledigt' }))
    const sheet = await screen.findByRole('dialog', { name: 'Training beenden?' })
    expect(within(sheet).getByText(/Alle Sätze erledigt/)).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Weiter trainieren' }))
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull())
    expect((await db.workouts.toArray())[0]?.endedAt).toBeUndefined()
  })

  it('übersprungene Sätze zählen nicht als offen; angefangene Übungen gelten als abgeschlossen', async () => {
    const { user } = await startTraining()
    const wes = (await db.workoutExercises.toArray()).sort((a, b) => a.orderIndex - b.orderIndex)
    const [first, second, ...others] = wes
    // Zweite Übung: 1 Satz gemacht, dann übersprungen; alle weiteren ganz übersprungen
    const secondSets = (await db.workoutSets.where('workoutExerciseId').equals(second!.id).toArray()).sort((a, b) => a.orderIndex - b.orderIndex)
    await db.workoutSets.update(secondSets[0]!.id, { completedAt: Date.now(), actualReps: 8, actualWeight: secondSets[0]!.targetWeight })
    await db.workoutExercises.bulkUpdate([second!, ...others].map((we) => ({ key: we.id, changes: { skipped: true } })))
    // Erst weiter, wenn die Oberfläche die Änderungen zeigt (auf langsamen Rechnern sonst zu früh geklickt)
    await waitFor(() => expect(screen.getAllByText('Übersprungen')).toHaveLength(others.length))
    await waitFor(() => expect(screen.getAllByRole('img', { name: /: erledigt, Sätze übersprungen$/ })).toHaveLength(1))

    const firstSets = await db.workoutSets.where('workoutExerciseId').equals(first!.id).count()
    for (let i = 1; i <= firstSets; i++) await user.click(await screen.findByRole('button', { name: `Satz ${i} erledigt` }))

    const sheet = await screen.findByRole('dialog', { name: 'Training beenden?' })
    expect(within(sheet).getByText(/Alle Sätze erledigt/)).toBeInTheDocument()
    expect(within(sheet).queryByText(/offen/)).toBeNull()
    expect(within(sheet).getByText(`${others.length} Übungen wurden übersprungen.`)).toBeInTheDocument()
    // Fortschritt: erste und angefangene zweite Übung zählen als fertig
    expect(screen.getByText(`2 / ${wes.length}`)).toBeInTheDocument()
    // Angefangene, dann übersprungene Übung: orange markiert (Häkchen-Feld und Satzzahl), die fertige grün
    const names = await db.exercises.bulkGet([first!.exerciseId, second!.exerciseId])
    const badgeOf = (name: string) => screen.getAllByText(name).map((el) => el.closest('button')?.querySelector('span span')).find(Boolean)!
    expect(badgeOf(names[1]!.name).className).toContain('text-warn')
    expect(screen.getByText('1/2 Sätze').closest('span')!.className).toContain('text-warn')
    expect(badgeOf(names[0]!.name).className).toContain('text-accent')
    // Strang links: Status je Übung
    expect(screen.getByRole('img', { name: `${names[0]!.name}: erledigt` })).toBeInTheDocument()
    expect(screen.getByRole('img', { name: `${names[1]!.name}: erledigt, Sätze übersprungen` })).toBeInTheDocument()
    expect(screen.getAllByRole('img', { name: /: übersprungen$/ })).toHaveLength(others.length)
  })

  it('angefangene Übung überspringen → bleibt beim Aufklappen orange, übersprungener Satz lässt sich gezielt wieder öffnen', async () => {
    const { user } = await startTraining()
    const [first] = (await db.workoutExercises.toArray()).sort((a, b) => a.orderIndex - b.orderIndex)
    const name = (await db.exercises.get(first!.exerciseId))!.name
    await user.click(await screen.findByRole('button', { name: 'Satz 1 erledigt' }))
    await user.click(screen.getAllByRole('button', { name: 'Übungsmenü' })[0]!)
    await user.click(await screen.findByRole('button', { name: /Übung überspringen/ }))
    await waitFor(async () => expect((await db.workoutExercises.get(first!.id))?.skipped).toBe(true))

    // Wieder aufklappen: bleibt übersprungen und orange
    await user.click(await screen.findByText(name))
    const reopen = await screen.findByRole('button', { name: 'Satz 2 übersprungen – wieder öffnen' })
    expect(reopen.className).toContain('bg-warn')
    expect(screen.getByText('übersprungen')).toBeInTheDocument()
    expect((await db.workoutExercises.get(first!.id))?.skipped).toBe(true)
    expect(screen.getByRole('img', { name: `${name}: erledigt, Sätze übersprungen` })).toBeInTheDocument()

    // Übersprungenen Satz doch machen
    const card = reopen.closest('section')!
    await user.click(reopen)
    await waitFor(async () => expect((await db.workoutExercises.get(first!.id))?.skipped).toBeFalsy())
    expect(await within(card).findByRole('button', { name: 'Satz 2 erledigt' })).toBeInTheDocument()
  })
})
