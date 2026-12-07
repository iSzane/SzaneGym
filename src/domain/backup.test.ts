import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from '@/domain/templates'
import { createCustomExercise } from '@/db/exercises'
import { getDayExercises, getDays } from '@/db/plans'
import { completeSet, finishWorkout, getExerciseSets, startWorkout } from '@/db/workouts'
import { getSettings, setSetting } from '@/db/settings'
import { BackupError, backupCounts, backupFileName, exportBackup, parseBackup, restoreBackup } from './backup'

async function filled() {
  const db = await freshDb()
  const plan = await createPlanFromTemplate('ok_uk_v_form', db)
  const [day] = await getDays(plan.id, db)
  const [pe] = await getDayExercises(day!.id, db)
  await createCustomExercise({ name: 'Meine Übung', primaryMuscle: 'chest', equipment: 'machine' } as never, db)
  const w = await startWorkout(day!.id, db)
  const we = (await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex'))[0]!
  const [s] = await getExerciseSets(we.id, db)
  await completeSet(s!.id, { weight: 45, reps: 8 }, db)
  await finishWorkout(w.id, db)
  await setSetting('userName', 'Max', db)
  return { db, pe: pe! }
}

describe('Backup', () => {
  it('Export → Restore in leere DB liefert dieselben Daten', async () => {
    const { db } = await filled()
    const file = parseBackup(JSON.stringify(await exportBackup(db)))
    expect(backupCounts(file)).toEqual({ workouts: 1, plans: 1, customExercises: 1 })

    const target = await freshDb()
    await createPlanFromTemplate('full_body', target) // wird überschrieben
    await restoreBackup(file, target)

    expect(await target.plans.count()).toBe(1)
    expect((await target.plans.toArray())[0]!.name).toContain('V-Form')
    expect(await target.workouts.count()).toBe(1)
    expect(await target.workoutSets.count()).toBe(await db.workoutSets.count())
    expect((await getSettings(target)).userName).toBe('Max')
    expect(await target.exercises.filter((e) => e.isCustom).count()).toBe(1)
    // Eingebaute Übungen sind wieder da und Verweise bleiben gültig
    expect(await target.exercises.count()).toBe(await db.exercises.count())
    const pes = await target.planExercises.toArray()
    expect((await target.exercises.bulkGet(pes.map((p) => p.exerciseId))).every(Boolean)).toBe(true)
  })

  it('lehnt fremde und kaputte Dateien ab', () => {
    expect(() => parseBackup('kein json')).toThrow(BackupError)
    expect(() => parseBackup('{"format":"anderes"}')).toThrow(/keine SzaneGym/)
    expect(() => parseBackup('{"format":"szanegym.backup","version":2}')).toThrow(/neueren/)
    expect(() => parseBackup('{"format":"szanegym.backup","version":1,"exportedAt":1,"data":{}}')).toThrow(/beschädigt/)
  })

  it('Dateiname enthält das Datum', () => {
    expect(backupFileName(new Date(2026, 11, 6))).toBe('szanegym-backup-2026-12-06.szanegym-backup')
  })
})
