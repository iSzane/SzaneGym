import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { firstWorkoutAt, markTutorialForExistingUsers } from './onboarding'
import { getSettings, setSetting } from './settings'

const workout = (id: string, startedAt: number, ended = true) => ({ id, name: 'A', notes: '', startedAt, endedAt: ended ? startedAt + 3_600_000 : undefined })

describe('Rundgang nur für neue Nutzer', () => {
  it('neue Installation (keine Trainings): Rundgang bleibt offen', async () => {
    const db = await freshDb()
    await markTutorialForExistingUsers(db)
    expect((await getSettings(db)).tutorialDone).toBeUndefined()
  })
  it('Update bei bestehenden Nutzern (Trainings vorhanden): gilt als gesehen', async () => {
    const db = await freshDb()
    await db.workouts.add(workout('w1', 1000))
    await markTutorialForExistingUsers(db)
    expect((await getSettings(db)).tutorialDone).toBe(true)
  })
  it('eine bewusste Entscheidung wird nicht überschrieben', async () => {
    const db = await freshDb()
    await setSetting('tutorialDone', false, db)
    await db.workouts.add(workout('w1', 1000))
    await markTutorialForExistingUsers(db)
    expect((await getSettings(db)).tutorialDone).toBe(false)
  })
})

describe('erstes Training', () => {
  it('frühestes abgeschlossenes Training, laufende zählen nicht', async () => {
    const db = await freshDb()
    expect(await firstWorkoutAt(db)).toBeUndefined()
    await db.workouts.bulkAdd([workout('a', 5000), workout('b', 2000), workout('c', 100, false)])
    expect(await firstWorkoutAt(db)).toBe(2000)
  })
})
