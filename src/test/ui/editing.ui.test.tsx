// @vitest-environment jsdom
// Oberfläche: Rückgängig, Datum/Dauer, Neuerungen-Fenster, Update-Prüfung, Dateigrenzen.
import { exerciseParts } from '@/lib/exerciseName'
import { fireEvent, renderHook, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { lastSeenVersion } from '@/app/whatsNew'
import { useUpdateCheck } from '@/app/UpdatePrompt'
import { getDayExercises, getDays } from '@/db/plans'
import { getSettings, setSetting } from '@/db/settings'
import { FileTooLargeError, readTextFile } from '@/lib/file'
import { db, freshApp, renderApp, screen, waitFor } from '../ui'

beforeEach(freshApp)

const DAY = 86_400_000

/** Ein abgeschlossenes Training gestern, 18:00–19:00 Uhr, mit altem Eigengewicht-Feld (bis 0.40.0), das nicht mehr zählt */
async function pastWorkout() {
  const start = new Date(Date.now() - DAY).setHours(18, 0, 0, 0)
  const exercise = (await db.exercises.toArray()).find((e) => e.name === 'Brustpresse (Maschine)')!
  await db.workouts.add({ id: 'w', name: 'Testtraining', notes: '', startedAt: start, endedAt: start + 3_600_000 })
  const old = { id: 'we', workoutId: 'w', exerciseId: exercise.id, orderIndex: 0, notes: '', baseWeight: 20 }
  await db.workoutExercises.add(old)
  await db.workoutSets.bulkAdd([0, 1].map((n) => ({ id: `s${n}`, workoutExerciseId: 'we', orderIndex: n, setType: 'working' as const, actualWeight: 80, actualReps: 10, completedAt: start + n * 60_000 })))
  return start
}

describe('Training nachträglich bearbeiten', () => {
  it('gelöschter Satz kommt mit „Rückgängig“ zurück; Volumen je Übung = Gesamtvolumen', async () => {
    await pastWorkout()
    const { user } = renderApp('/history/w')
    // 2 × 80 kg × 10 – in der Kachel und bei der Übung
    expect(await screen.findAllByText(/^1\.600 kg$/)).toHaveLength(2)
    await user.click(screen.getByRole('button', { name: 'Satz 2 bearbeiten' }))
    // RIR-Eingabe ist ausgeschaltet → auch hier keine Auswahl
    expect(within(await screen.findByRole('dialog')).queryByText('RIR')).toBeNull()
    await user.click(screen.getByRole('button', { name: 'Satz löschen' }))
    await waitFor(async () => expect(await db.workoutSets.count()).toBe(1))
    await user.click(await screen.findByRole('button', { name: 'Rückgängig' }))
    await waitFor(async () => expect(await db.workoutSets.count()).toBe(2))
    expect(await screen.findByText('Wiederhergestellt')).toBeInTheDocument()
  })

  it('mit eingeschalteter RIR-Eingabe gibt es die Auswahl', async () => {
    await pastWorkout()
    await setSetting('showRir', true, db)
    const { user } = renderApp('/history/w')
    await user.click(await screen.findByRole('button', { name: 'Satz 1 bearbeiten' }))
    expect(within(await screen.findByRole('dialog')).getByText('RIR')).toBeInTheDocument()
  })

  it('Datum, Beginn und Dauer ändern', async () => {
    const start = await pastWorkout()
    const { user } = renderApp('/history/w')
    await user.click(await screen.findByRole('button', { name: 'Datum und Dauer ändern' }))
    const sheet = await screen.findByRole('dialog', { name: 'Datum und Dauer' })
    fireEvent.change(within(sheet).getByLabelText('Beginn'), { target: { value: '17:30' } })
    await user.click(within(sheet).getByRole('button', { name: 'Dauer in Minuten erhöhen' }))
    expect(within(sheet).getByText('Ende: 18:35 Uhr')).toBeInTheDocument()
    await user.click(within(sheet).getByRole('button', { name: 'Speichern' }))
    await waitFor(async () => expect(await db.workouts.get('w')).toMatchObject({ startedAt: start - 30 * 60_000, endedAt: start + 35 * 60_000 }))
    expect(await screen.findByText('1 h 05 min')).toBeInTheDocument()
  })

  it('unmögliche Zeiten werden erklärt statt gespeichert', async () => {
    const start = await pastWorkout()
    const { user } = renderApp('/history/w')
    await user.click(await screen.findByRole('button', { name: 'Datum und Dauer ändern' }))
    const sheet = await screen.findByRole('dialog', { name: 'Datum und Dauer' })
    fireEvent.change(within(sheet).getByLabelText('Datum'), { target: { value: '2099-01-01' } })
    await user.click(within(sheet).getByRole('button', { name: 'Speichern' }))
    expect(await within(sheet).findByRole('alert')).toHaveTextContent('Zukunft')
    expect((await db.workouts.get('w'))!.startedAt).toBe(start)
  })
})

describe('Planübung entfernen', () => {
  it('„Rückgängig“ setzt sie wieder an ihre Stelle', async () => {
    const { activePlanId } = await getSettings(db)
    const [day] = await getDays(activePlanId!, db)
    const before = await getDayExercises(day!.id, db)
    const name = exerciseParts(await db.exercises.get(before[1]!.exerciseId)).title
    const { user } = renderApp(`/plans/${activePlanId}/days/${day!.id}`)
    await user.click(await screen.findByText(name))
    await user.click(await screen.findByRole('button', { name: 'Aus dem Tag entfernen' }))
    await waitFor(async () => expect(await getDayExercises(day!.id, db)).toHaveLength(before.length - 1))
    await user.click(await screen.findByRole('button', { name: 'Rückgängig' }))
    await waitFor(async () => expect((await getDayExercises(day!.id, db)).map((p) => p.id)).toEqual(before.map((p) => p.id)))
  })
})

describe('Neu in dieser Version', () => {
  it('erscheint einmal für Nutzer einer älteren Fassung, danach nicht mehr', async () => {
    await pastWorkout()
    localStorage.clear()
    const { user } = renderApp('/')
    const sheet = await screen.findByRole('dialog', { name: /Neu in Version/ })
    await user.click(within(sheet).getByRole('button', { name: 'Alles klar' }))
    expect(screen.queryByRole('dialog', { name: /Neu in Version/ })).toBeNull()
    expect(lastSeenVersion()).toBe(__APP_VERSION__)
  })

  it('neue Nutzer sehen es nicht, die Version wird still gemerkt', async () => {
    localStorage.clear()
    renderApp('/')
    await waitFor(() => expect(lastSeenVersion()).toBe(__APP_VERSION__))
    expect(screen.queryByRole('dialog', { name: /Neu in Version/ })).toBeNull()
  })

  it('lässt sich in den Einstellungen wieder öffnen', async () => {
    const { user } = renderApp('/settings')
    await user.click(await screen.findByRole('button', { name: 'Was ist neu?' }))
    expect(await screen.findByRole('dialog', { name: /Neu in Version/ })).toBeInTheDocument()
  })
})

describe('Einstellungen', () => {
  it('Tippfehler bei der Körpergröße löscht den alten Wert nicht, leeren schon', async () => {
    await setSetting('heightCm', 180, db)
    const { user } = renderApp('/settings')
    const input = await screen.findByDisplayValue('180')
    await user.clear(input)
    await user.type(input, '18')
    await user.tab()
    expect(input).toHaveValue('180')
    expect((await getSettings(db)).heightCm).toBe(180)
    await user.clear(input)
    await user.tab()
    await waitFor(async () => expect((await getSettings(db)).heightCm).toBeUndefined())
  })
})

describe('Update-Prüfung beim Zurückkehren', () => {
  it('sucht höchstens alle 15 Minuten und verträgt fehlendes Netz', () => {
    vi.useFakeTimers()
    try {
      const update = vi.fn(() => Promise.reject(new Error('offline')))
      renderHook(() => useUpdateCheck({ update }))
      const comeBack = () => document.dispatchEvent(new Event('visibilitychange'))
      comeBack()
      expect(update).not.toHaveBeenCalled()
      vi.advanceTimersByTime(16 * 60_000)
      comeBack()
      comeBack()
      expect(update).toHaveBeenCalledTimes(1)
      vi.advanceTimersByTime(16 * 60_000)
      comeBack()
      expect(update).toHaveBeenCalledTimes(2)
    } finally {
      vi.useRealTimers()
    }
  })
})

describe('Dateigrenze', () => {
  it('liest kleine Dateien und lehnt zu große ab, ohne sie zu lesen', async () => {
    const text = vi.fn(async () => 'ok')
    expect(await readTextFile({ size: 10, text } as unknown as File, 1)).toBe('ok')
    await expect(readTextFile({ size: 1_000_001, text } as unknown as File, 1)).rejects.toThrow(FileTooLargeError)
    expect(text).toHaveBeenCalledTimes(1)
  })
})
