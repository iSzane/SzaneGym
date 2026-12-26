import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from '@/domain/templates'
import { getDayExercises, getDays, updatePlanExercise } from './plans'
import { createCustomExercise, deleteCustomExercise, exerciseUsage, updateCustomExercise } from './exercises'
import {
  addExerciseToWorkout,
  completeSet,
  deleteFinishedSet,
  discardWorkout,
  finishWorkout,
  getExerciseSets,
  nextSuggestions,
  removeWorkoutExercise,
  startWorkout,
  swapWorkoutExercise,
  updateFinishedSet,
} from './workouts'
import { exerciseOverviews, startOfWeek, volumeStatus, weeklyVolume, workoutSummaries } from './stats'
import type { SzaneGymDB } from './db'

async function setup() {
  const db = await freshDb()
  const plan = await createPlanFromTemplate('ok_uk_v_form', db)
  const [day] = await getDays(plan.id, db)
  const [first] = await getDayExercises(day!.id, db)
  await updatePlanExercise(first!.id, { startWeight: 45, sets: 3, repMin: 6, repMax: 8 }, db)
  return { db, day: day! }
}

const byKey = async (db: SzaneGymDB, key: string) => (await db.exercises.where('key').equals(key).first())!

/** Training mit nur der ersten Übung absolvieren (restliche Übungen bleiben offen und werden beim Beenden verworfen) */
async function doFirstExercise(db: SzaneGymDB, dayId: string, reps: number[], weight?: number) {
  const w = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
  for (const [j, s] of (await getExerciseSets(we!.id, db)).entries()) {
    await completeSet(s.id, { weight: weight ?? s.targetWeight ?? 20, reps: reps[j]! }, db)
  }
  await finishWorkout(w.id, db)
  return { workout: w, we: we! }
}

describe('Übung im Training hinzufügen / tauschen / entfernen', () => {
  it('fügt eine Übung mit Vorschlag aus der Historie hinzu', async () => {
    const { db, day } = await setup()
    const lat = await byKey(db, 'cable_lateral_raise')
    const w = await startWorkout(day.id, db)
    const before = await db.workoutExercises.where('workoutId').equals(w.id).count()
    const we = await addExerciseToWorkout(w.id, lat.id, db)
    expect(we.orderIndex).toBe(before)
    const sets = await getExerciseSets(we.id, db)
    expect(sets).toHaveLength(3) // Standard: 3 Sätze
    expect(sets[0]!.targetReps).toBe(6)
  })

  it('übernimmt Plan-Vorgaben, wenn die Übung schon in einem Plan steckt', async () => {
    const { db, day } = await setup()
    const hip = await byKey(db, 'hip_thrust_machine') // Plan: 3 × 8–10
    const w = await startWorkout(day.id, db)
    const we = await addExerciseToWorkout(w.id, hip.id, db)
    expect(we.repMin).toBe(8)
    expect(we.repMax).toBe(10)
  })

  it('tauscht eine Übung, solange kein Satz erledigt ist', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    const alt = await byKey(db, 'incline_press_dumbbell')
    const swapped = await swapWorkoutExercise(we!.id, alt.id, db)
    expect(swapped.id).toBe(we!.id)
    expect(swapped.exerciseId).toBe(alt.id)
    expect(swapped.repMax).toBe(8) // Vorgaben der ursprünglichen Übung bleiben
    expect(await getExerciseSets(we!.id, db)).toHaveLength(3)

    const [s1] = await getExerciseSets(we!.id, db)
    await completeSet(s1!.id, { weight: 20, reps: 8 }, db)
    await expect(swapWorkoutExercise(we!.id, alt.id, db)).rejects.toThrow(/erledigt/)
    await expect(removeWorkoutExercise(we!.id, db)).rejects.toThrow()
  })

  it('beim Tauschen gelten die Plan-Vorgaben der neuen Übung, nicht die der alten', async () => {
    const { db, day } = await setup()
    const hip = await byKey(db, 'hip_thrust_machine') // Plan: 3 × 8–10
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    await db.workoutExercises.update(we!.id, { repMin: 5, repMax: 6 })
    const swapped = await swapWorkoutExercise(we!.id, hip.id, db)
    expect(swapped).toMatchObject({ repMin: 8, repMax: 10 })
  })

  it('entfernt eine unberührte Übung', async () => {
    const { db, day } = await setup()
    const w = await startWorkout(day.id, db)
    const wes = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    await removeWorkoutExercise(wes[1]!.id, db)
    expect(await db.workoutExercises.where('workoutId').equals(w.id).count()).toBe(wes.length - 1)
  })
})

describe('Vergangene Trainings bearbeiten', () => {
  it('Satz korrigieren baut Rekorde und Vorschläge neu auf', async () => {
    const { db, day } = await setup()
    await doFirstExercise(db, day.id, [7, 7, 6]) // Basis
    const second = await doFirstExercise(db, day.id, [8, 8, 7]) // Rekord
    expect((await workoutSummaries(db))[0]!.records).toBeGreaterThan(0)

    // Versehentlich zu viel eingetragen → korrigieren auf 6: kein Rekord mehr
    const sets = await getExerciseSets(second.we.id, db)
    for (const s of sets) await updateFinishedSet(s.id, { weight: 45, reps: 6 }, db)
    expect((await workoutSummaries(db))[0]!.records).toBe(0)
  })

  it('Satz löschen entfernt am Ende Übung und Training', async () => {
    const { db, day } = await setup()
    const { workout, we } = await doFirstExercise(db, day.id, [8, 8, 8])
    const sets = await getExerciseSets(we.id, db)
    expect((await deleteFinishedSet(sets[0]!.id, db))?.workout).toBeUndefined()
    await deleteFinishedSet(sets[1]!.id, db)
    const last = await deleteFinishedSet(sets[2]!.id, db)
    expect(last?.workout?.id).toBe(workout.id)
    expect(await db.workouts.get(workout.id)).toBeUndefined()
    expect(await db.personalRecords.count()).toBe(0)
  })

  it('Training löschen stellt frühere Rekorde wieder her', async () => {
    const { db, day } = await setup()
    await doFirstExercise(db, day.id, [7, 7, 6])
    const second = await doFirstExercise(db, day.id, [8, 8, 8])
    await discardWorkout(second.workout.id, db)
    const rec = await db.personalRecords.toArray()
    expect(rec.length).toBeGreaterThan(0)
    expect(rec.every((r) => r.workoutSetId !== undefined)).toBe(true)
    expect((await workoutSummaries(db))).toHaveLength(1)
  })
})

describe('Fürs nächste Mal', () => {
  it('liefert Vorschläge nur für das jüngste Training der Übung', async () => {
    const { db, day } = await setup()
    const a = await doFirstExercise(db, day.id, [8, 8, 8])
    let sug = await nextSuggestions(a.workout.id, db)
    expect(sug).toHaveLength(1)
    expect(sug[0]!.suggestion.type).toBe('weight_up')
    expect(sug[0]!.suggestion.weight).toBe(47.5)

    await doFirstExercise(db, day.id, [8, 8, 8], 47.5)
    sug = await nextSuggestions(a.workout.id, db)
    expect(sug).toHaveLength(0) // veraltet
  })
})

describe('Wochenvolumen', () => {
  it('zählt Arbeitssätze: Hauptmuskel voll, weitere Muskeln halb', async () => {
    const { db, day } = await setup()
    const ex = (await db.exercises.get((await getDayExercises(day.id, db))[0]!.exerciseId))!
    await doFirstExercise(db, day.id, [8, 8, 8])
    const vol = await weeklyVolume(startOfWeek(), db)
    const main = vol.find((v) => v.muscle === ex.primaryMuscle)!
    expect(main.sets).toBeGreaterThanOrEqual(3)
    const sec = ex.secondaryMuscles[0]
    if (sec) expect(vol.find((v) => v.muscle === sec)!.sets).toBe(1.5)
    // Vorwoche ist leer
    expect((await weeklyVolume(startOfWeek() - 7 * 86_400_000, db)).every((v) => v.sets === 0)).toBe(true)
  })

  it('Ampel', () => {
    expect([volumeStatus(5.5), volumeStatus(6), volumeStatus(12), volumeStatus(12.5)]).toEqual(['low', 'ok', 'ok', 'high'])
  })
})

describe('Eigene Übungen', () => {
  const input = { name: 'Meine Übung', primaryMuscle: 'chest', equipment: 'machine', category: 'compound' } as const

  it('bearbeiten', async () => {
    const db = await freshDb()
    const ex = await createCustomExercise(input, db)
    await updateCustomExercise(ex.id, { ...input, name: ' Neu ', primaryMuscle: 'lats', defaultWeightStep: 5 }, db)
    const got = (await db.exercises.get(ex.id))!
    expect([got.name, got.primaryMuscle, got.defaultWeightStep]).toEqual(['Neu', 'lats', 5])
    await expect(updateCustomExercise((await byKey(db, 'pec_deck')).id, input, db)).rejects.toThrow()
  })

  it('löschen: ungenutzt → weg, genutzt → archiviert und aus Plänen entfernt', async () => {
    const { db, day } = await setup()
    const unused = await createCustomExercise(input, db)
    expect((await deleteCustomExercise(unused.id, db)).archived).toBe(false)
    expect(await db.exercises.get(unused.id)).toBeUndefined()

    const used = await createCustomExercise({ ...input, name: 'Genutzt' }, db)
    const w = await startWorkout(day.id, db)
    const we = await addExerciseToWorkout(w.id, used.id, db)
    const [s] = await getExerciseSets(we.id, db)
    await completeSet(s!.id, { weight: 30, reps: 8 }, db)
    await finishWorkout(w.id, db)
    expect(await exerciseUsage(used.id, db)).toEqual({ planExercises: 0, workouts: 1 })

    expect((await deleteCustomExercise(used.id, db)).archived).toBe(true)
    expect((await db.exercises.get(used.id))!.archivedAt).toBeTruthy()
  })

  it('Bibliothek kennt das zuletzt benutzte Gewicht', async () => {
    const { db, day } = await setup()
    await doFirstExercise(db, day.id, [8, 8, 8])
    const ov = await exerciseOverviews(db)
    expect(ov[0]!.last.weight).toBe(45)
    expect(ov[0]!.last.reps).toBe(8)
  })
})

describe('Plan-Vorgaben für spontane Übungen', () => {
  it('nimmt die Vorgaben aus dem aktiven Plan, nicht aus einem beliebigen anderen', async () => {
    const { addDay, addExerciseToDay, createPlan, setActivePlan } = await import('./plans')
    const { knownPlanExercise } = await import('./workouts')
    const db = await freshDb()
    const lat = await byKey(db, 'lat_pulldown')
    const plans = []
    for (const [name, repMax] of [['A', 10], ['B', 15], ['C', 20]] as const) {
      const plan = await createPlan(name, db)
      const day = await addDay(plan.id, 'T', db)
      const pe = await addExerciseToDay(day.id, lat, db)
      await db.planExercises.update(pe.id, { repMax })
      plans.push(plan)
    }
    await setActivePlan(plans[1]!.id, db)
    expect((await knownPlanExercise(lat.id, db))?.repMax).toBe(15)
    // ohne aktiven Plan mit der Übung: zuletzt geänderter Plan, archivierte zählen nicht
    await setActivePlan(plans[0]!.id, db)
    await db.planExercises.where('exerciseId').equals(lat.id).filter((pe) => pe.repMax === 10).delete()
    await db.plans.update(plans[1]!.id, { updatedAt: 1 })
    await db.plans.update(plans[2]!.id, { updatedAt: 2 })
    expect((await knownPlanExercise(lat.id, db))?.repMax).toBe(20)
    await db.plans.update(plans[2]!.id, { archivedAt: Date.now() })
    expect((await knownPlanExercise(lat.id, db))?.repMax).toBe(15)
  })
})

describe('Historie: Training nur mit Aufwärmsätzen', () => {
  it('verdrängt nicht das letzte echte Training', async () => {
    const { exerciseHistory } = await import('./workouts')
    const { db, day } = await setup()
    await doFirstExercise(db, day.id, [8, 8, 8], 45)
    // Training, in dem bei dieser Übung nur ein Aufwärmsatz erledigt wurde
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).sortBy('orderIndex')
    await db.workoutSets.add({ id: 'warm', workoutExerciseId: we!.id, orderIndex: -1, setType: 'warmup', actualWeight: 20, actualReps: 10, completedAt: Date.now() })
    await completeSet('warm', { weight: 20, reps: 10 }, db)
    await finishWorkout(w.id, db)
    const sessions = await exerciseHistory(we!.exerciseId, db, { limit: 1 })
    expect(sessions).toHaveLength(1)
    expect(sessions[0]!.sets[0]!.weight).toBe(45)
  })
})
