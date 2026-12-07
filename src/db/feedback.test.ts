import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { addDay, addExerciseToDay, createPlan, updatePlanExercise } from './plans'
import { addFinishedSet, completeSet, finishWorkout, getExerciseSets, lastExerciseNote, setExerciseNote, setWorkoutFeedback, startWorkout } from './workouts'
import { loadExportWorkouts } from './exportData'
import { workoutsToCsv, workoutsToPdfLines } from '@/domain/exportData'
import { buildPdf } from '@/domain/pdf'
import type { SzaneGymDB } from './db'

async function dayWith(db: SzaneGymDB, key: string) {
  const plan = await createPlan('Test', db)
  const day = await addDay(plan.id, 'Tag', db)
  const exercise = (await db.exercises.where('key').equals(key).first())!
  const pe = await addExerciseToDay(day.id, exercise, db)
  return { day, pe, exercise }
}

async function train(db: SzaneGymDB, dayId: string, feedback = {}) {
  const w = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
  for (const s of await getExerciseSets(we!.id, db)) await completeSet(s.id, { weight: s.targetWeight ?? 50, reps: s.targetReps ?? 8 }, db)
  await finishWorkout(w.id, db, feedback)
  return { workout: w, we: we! }
}

describe('Bewertung und Notizen', () => {
  it('Bewertung und Begründung werden beim Beenden gespeichert', async () => {
    const db = await freshDb()
    const { day } = await dayWith(db, 'bench_press_barbell')
    const { workout } = await train(db, day.id, { rating: 4, notes: ' Gute Form, Maschine besetzt ' })
    const saved = await db.workouts.get(workout.id)
    expect(saved).toMatchObject({ rating: 4, notes: 'Gute Form, Maschine besetzt' })
  })

  it('ungültige Sterne werden ignoriert, Bewertung lässt sich später ändern und löschen', async () => {
    const db = await freshDb()
    const { day } = await dayWith(db, 'bench_press_barbell')
    const { workout } = await train(db, day.id, { rating: 9 })
    expect((await db.workouts.get(workout.id))!.rating).toBeUndefined()
    await setWorkoutFeedback(workout.id, { rating: 2 }, db)
    expect((await db.workouts.get(workout.id))!.rating).toBe(2)
    await setWorkoutFeedback(workout.id, { rating: undefined }, db)
    expect((await db.workouts.get(workout.id))!.rating).toBeUndefined()
  })

  it('Übungsnotiz erscheint beim nächsten Training als letzte Notiz', async () => {
    const db = await freshDb()
    const { day, exercise } = await dayWith(db, 'bench_press_barbell')
    const first = await train(db, day.id)
    await setExerciseNote(first.we.id, ' Schulter zwickt ', db)
    const note = await lastExerciseNote(exercise.id, Date.now() + 1000, db)
    expect(note?.note).toBe('Schulter zwickt')
    // Das Training selbst sieht seine eigene Notiz nicht als „letzte“
    expect(await lastExerciseNote(exercise.id, first.workout.startedAt, db)).toBeUndefined()
  })
})

describe('Satz nachtragen', () => {
  it('fügt einen erledigten Satz an und baut Rekorde neu auf', async () => {
    const db = await freshDb()
    const { day, pe, exercise } = await dayWith(db, 'bench_press_barbell')
    await updatePlanExercise(pe.id, { startWeight: 60, sets: 2 }, db)
    const { we } = await train(db, day.id)
    await addFinishedSet(we.id, { weight: 100, reps: 5 }, db)
    const sets = (await getExerciseSets(we.id, db)).filter((s) => s.completedAt)
    expect(sets).toHaveLength(3)
    expect(sets[2]).toMatchObject({ setType: 'working', actualWeight: 100, actualReps: 5 })
    const records = await db.personalRecords.where('exerciseId').equals(exercise.id).toArray()
    expect(records.find((r) => r.type === 'max_weight')?.value).toBe(100)
  })
})

describe('Startgewicht für neue Übungen', () => {
  it('wird aus einer trainierten ähnlichen Übung geschätzt', async () => {
    const db = await freshDb()
    const { day: day1, pe } = await dayWith(db, 'bench_press_barbell')
    await updatePlanExercise(pe.id, { startWeight: 80, sets: 2 }, db)
    await train(db, day1.id)
    const plan = await createPlan('Zweitplan', db)
    const day2 = await addDay(plan.id, 'Tag', db)
    const other = (await db.exercises.filter((e) => e.primaryMuscle === 'chest' && e.key !== 'bench_press_barbell' && e.type === 'weight_reps').first())!
    await addExerciseToDay(day2.id, other, db)
    const w = await startWorkout(day2.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    const sets = await getExerciseSets(we!.id, db)
    expect(we!.estimatedStart).toBe(true)
    expect(sets[0]!.targetWeight).toBeGreaterThan(0)
    expect(sets[0]!.targetWeight).toBeLessThan(80)
  })

  it('ohne Vergleichsübung bleibt das Gewicht leer', async () => {
    const db = await freshDb()
    const { day } = await dayWith(db, 'bench_press_barbell')
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    expect(we!.estimatedStart).toBeUndefined()
  })
})

describe('Export', () => {
  it('CSV: Kopfzeile, eine Zeile je Satz, Semikolon und Dezimalkomma', async () => {
    const db = await freshDb()
    const { day, pe } = await dayWith(db, 'bench_press_barbell')
    await updatePlanExercise(pe.id, { startWeight: 62.5, sets: 2 }, db)
    await train(db, day.id, { rating: 5, ratingNote: 'stark; sehr "gut"' })
    const csv = workoutsToCsv(await loadExportWorkouts({}, db))
    const lines = csv.replace('﻿', '').trim().split('\r\n')
    expect(lines).toHaveLength(3)
    expect(lines[0]).toContain('Gewicht (kg)')
    expect(lines[1]).toContain(';62,5;')
    expect(lines[1]).toContain('"stark; sehr ""gut"""')
  })

  it('PDF ist ein gültiges Dokument mit Umlauten', async () => {
    const db = await freshDb()
    const { day } = await dayWith(db, 'bench_press_barbell')
    await train(db, day.id, { rating: 3, notes: 'Größe – äöü' })
    const pdf = buildPdf(workoutsToPdfLines(await loadExportWorkouts({}, db), { title: 'Bericht' }))
    const text = String.fromCharCode(...pdf)
    expect(text.startsWith('%PDF-1.4')).toBe(true)
    expect(text).toContain('%%EOF')
    expect(text).toContain('/Type /Page ')
    // startxref zeigt auf die xref-Tabelle
    const pos = Number(/startxref\n(\d+)/.exec(text)![1])
    expect(text.slice(pos, pos + 4)).toBe('xref')
  })

  it('PDF bricht viele Zeilen auf mehrere Seiten um', () => {
    const lines = Array.from({ length: 200 }, (_, i) => ({ cols: [{ text: `Zeile ${i}` }] }))
    const text = String.fromCharCode(...buildPdf(lines))
    expect(/\/Count (\d+)/.exec(text)![1]).not.toBe('1')
  })
})

describe('Plan als PDF', () => {
  it('enthält Übungen, Gewichte nur auf Wunsch, und ist ein gültiges PDF', async () => {
    const db = await freshDb()
    const { pe } = await dayWith(db, 'bench_press_barbell')
    await updatePlanExercise(pe.id, { startWeight: 62.5, notes: 'Sitz 4' }, db)
    const plan = (await db.plans.toArray())[0]!
    const { exportPlan } = await import('@/domain/shareFormat')
    const { planToPdfLines } = await import('@/domain/exportData')
    const withW = planToPdfLines(await exportPlan(plan.id, { includeWeights: true }, db))
    const without = planToPdfLines(await exportPlan(plan.id, { includeWeights: false }, db))
    const flat = (l: typeof withW) => l.flatMap((x) => x.cols.map((c) => c.text)).join('|')
    expect(flat(withW)).toContain('62,5 kg')
    expect(flat(without)).not.toContain('62,5 kg')
    expect(flat(withW)).toContain('Sitz 4')
    const text = String.fromCharCode(...buildPdf(withW))
    expect(text.startsWith('%PDF-1.4')).toBe(true)
  })
})
