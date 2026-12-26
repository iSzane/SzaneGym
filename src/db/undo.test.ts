import { describe, expect, it } from 'vitest'
import { createPlanFromTemplate } from '@/domain/templates'
import { freshDb } from '@/test/testDb'
import { bodyEntries, deleteBodyEntry, restoreBodyEntry, saveBodyEntry } from './body'
import type { SzaneGymDB } from './db'
import { deleteDay, getDayExercises, getDays, removePlanExercise, restorePlanExercise } from './plans'
import { workoutSummaries } from './stats'
import { completeSet, deleteFinishedSet, exerciseHistory, finishWorkout, getExerciseSets, restoreFinishedSet, startWorkout, updateWorkoutTime } from './workouts'

const HOUR = 3_600_000
const DAY = 24 * HOUR

async function setup() {
  const db = await freshDb()
  const plan = await createPlanFromTemplate('ok_uk_v_form', db)
  const [day] = await getDays(plan.id, db)
  return { db, day: day! }
}

/** Training mit nur der ersten Übung, `daysAgo` Tage zurückdatiert */
async function train(db: SzaneGymDB, dayId: string, weight: number, daysAgo: number) {
  const w = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
  for (const s of await getExerciseSets(we!.id, db)) await completeSet(s.id, { weight, reps: 8 }, db)
  await finishWorkout(w.id, db)
  const start = Date.now() - daysAgo * DAY
  await updateWorkoutTime(w.id, start, start + HOUR, db)
  return { id: w.id, we: we!, start }
}

const dump = async (db: SzaneGymDB) => ({
  workouts: await db.workouts.orderBy('id').toArray(),
  wes: await db.workoutExercises.orderBy('id').toArray(),
  sets: await db.workoutSets.orderBy('id').toArray(),
  records: (await db.personalRecords.toArray()).map(({ id: _id, ...r }) => r).sort((a, b) => `${a.type}${a.value}`.localeCompare(`${b.type}${b.value}`)),
  weights: (await db.planExercises.orderBy('id').toArray()).map((p) => p.startWeight),
})

describe('Rückgängig', () => {
  it('Satz: Daten, Rekorde und Plangewicht sind danach wie vorher', async () => {
    const { db, day } = await setup()
    await train(db, day.id, 40, 7)
    const second = await train(db, day.id, 50, 1)
    const before = await dump(db)
    const deleted = await deleteFinishedSet((await getExerciseSets(second.we.id, db))[0]!.id, db)
    expect(await dump(db)).not.toEqual(before)
    await restoreFinishedSet(deleted!, db)
    expect(await dump(db)).toEqual(before)
  })

  it('letzter Satz: auch Übung und Training kommen zurück', async () => {
    const { db, day } = await setup()
    const only = await train(db, day.id, 40, 1)
    const [first, ...rest] = await getExerciseSets(only.we.id, db)
    for (const s of rest) await deleteFinishedSet(s.id, db)
    const before = await dump(db)
    const deleted = await deleteFinishedSet(first!.id, db)
    expect(deleted?.workout?.id).toBe(only.id)
    expect(await db.workouts.count()).toBe(0)
    await restoreFinishedSet(deleted!, db)
    expect(await dump(db)).toEqual(before)
  })

  it('Planübung kommt an ihre alte Stelle zurück, mit allen Einstellungen', async () => {
    const { db, day } = await setup()
    const before = await getDayExercises(day.id, db)
    for (const index of [0, 2, before.length - 1]) {
      const removed = await removePlanExercise(before[index]!.id, db)
      expect(await getDayExercises(day.id, db)).toHaveLength(before.length - 1)
      await restorePlanExercise(removed!, db)
      expect(await getDayExercises(day.id, db)).toEqual(before)
    }
  })

  it('Planübung: Tag inzwischen gelöscht → keine verwaiste Übung', async () => {
    const { db, day } = await setup()
    const removed = await removePlanExercise((await getDayExercises(day.id, db))[0]!.id, db)
    await deleteDay(day.id, db)
    await expect(restorePlanExercise(removed!, db)).rejects.toThrow()
    expect(await db.planExercises.get(removed!.id)).toBeUndefined()
  })

  it('Körperdaten: kommt zurück, überschreibt aber keinen neuen Eintrag', async () => {
    const { db } = await setup()
    await saveBodyEntry(Date.now(), { weight: 80 }, db)
    const [entry] = await bodyEntries(db)
    await deleteBodyEntry(entry!.id, db)
    await restoreBodyEntry(entry!, db)
    expect(await bodyEntries(db)).toEqual([entry])
    await deleteBodyEntry(entry!.id, db)
    await saveBodyEntry(Date.now(), { weight: 90 }, db)
    await expect(restoreBodyEntry(entry!, db)).rejects.toThrow()
    expect((await bodyEntries(db)).map((e) => e.weight)).toEqual([90])
  })
})

describe('Datum und Dauer ändern', () => {
  it('verschiebt die Sätze mit und berechnet Reihenfolge und Rekorde neu', async () => {
    const { db, day } = await setup()
    const a = await train(db, day.id, 40, 7)
    const b = await train(db, day.id, 50, 1)
    expect((await workoutSummaries(db))[0]!.records).toBeGreaterThan(0)
    const setBefore = (await getExerciseSets(b.we.id, db))[0]!
    // Das schwerere Training war in Wirklichkeit das frühere → kein Rekord mehr, nur noch die Basis
    const start = a.start - 3 * DAY
    await updateWorkoutTime(b.id, start, start + 50 * 60_000, db)
    const summaries = await workoutSummaries(db)
    expect(summaries.map((s) => s.workout.id)).toEqual([a.id, b.id])
    expect(summaries.map((s) => s.records)).toEqual([0, 0])
    expect(summaries[1]!.durationMs).toBe(50 * 60_000)
    expect((await getExerciseSets(b.we.id, db))[0]!.completedAt! - setBefore.completedAt!).toBe(start - b.start)
    expect((await exerciseHistory(a.we.exerciseId, db))[0]!.workout.id).toBe(a.id)
  })

  it('nur die Dauer ändern lässt die Sätze in Ruhe', async () => {
    const { db, day } = await setup()
    const w = await train(db, day.id, 40, 2)
    const sets = await getExerciseSets(w.we.id, db)
    await updateWorkoutTime(w.id, w.start, w.start + 45 * 60_000, db)
    expect(await getExerciseSets(w.we.id, db)).toEqual(sets)
    expect((await workoutSummaries(db))[0]!.durationMs).toBe(45 * 60_000)
  })

  it('lehnt unmögliche Zeiten ab und ändert dann nichts', async () => {
    const { db, day } = await setup()
    const w = await train(db, day.id, 40, 2)
    const before = await dump(db)
    await expect(updateWorkoutTime(w.id, w.start, w.start, db)).rejects.toThrow()
    await expect(updateWorkoutTime(w.id, Number.NaN, w.start, db)).rejects.toThrow()
    await expect(updateWorkoutTime(w.id, w.start, w.start + 11 * HOUR, db)).rejects.toThrow()
    await expect(updateWorkoutTime(w.id, Date.now(), Date.now() + HOUR, db)).rejects.toThrow(/Zukunft/)
    const running = await startWorkout(day.id, db)
    await expect(updateWorkoutTime(running.id, w.start, w.start + HOUR, db)).rejects.toThrow(/abgeschlossene/)
    await db.workoutExercises.where('workoutId').equals(running.id).delete()
    expect((await dump(db)).workouts.find((x) => x.id === w.id)).toEqual(before.workouts[0])
  })
})

describe('Volumen mit Eigengewicht des Geräts', () => {
  it('der Verlauf liefert das Eigengewicht mit, die Gesamtsumme rechnet damit', async () => {
    const { db, day } = await setup()
    const w = await train(db, day.id, 40, 2)
    const count = (await getExerciseSets(w.we.id, db)).length
    expect((await workoutSummaries(db))[0]!.volume).toBe(count * 40 * 8)
    await db.workoutExercises.update(w.we.id, { baseWeight: 20 })
    expect((await workoutSummaries(db))[0]!.volume).toBe(count * 60 * 8)
    expect((await exerciseHistory(w.we.exerciseId, db))[0]!.sets[0]).toMatchObject({ weight: 40, baseWeight: 20 })
  })
})
