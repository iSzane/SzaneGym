import { afterEach, describe, expect, it } from 'vitest'
import { overallStats, type WorkoutSummary } from './stats'
import { SzaneGymDB } from './db'
import { bmi, bodyEntries, dayStart, saveBodyEntry, weightChange } from './body'
import { newId } from '@/lib/id'

const at = (y: number, m: number, d: number, h = 18) => new Date(y, m - 1, d, h).getTime()
const summary = (startedAt: number, volume = 1000): WorkoutSummary => ({
  workout: { id: newId(), name: 'T', startedAt, endedAt: startedAt + 3_600_000, notes: '' },
  durationMs: 3_600_000,
  volume,
  setCount: 10,
  exerciseCount: 4,
  records: 1,
  delta: null,
})

describe('Gesamtstatistik', () => {
  // Mittwoch, 9.12.2026
  const now = new Date(2026, 11, 9, 12)

  it('zählt Wochen, Serie und Summen', () => {
    const s = [
      summary(at(2026, 12, 8)), // diese Woche
      summary(at(2026, 12, 3)), // letzte Woche
      summary(at(2026, 12, 1)),
      summary(at(2026, 11, 24)), // vorletzte
      summary(at(2026, 11, 10)), // Lücke davor
    ]
    const o = overallStats(s, 12, now)
    expect(o.workouts).toBe(5)
    expect(o.volume).toBe(5000)
    expect(o.records).toBe(5)
    expect(o.avgMs).toBe(3_600_000)
    expect(o.weekStreak).toBe(3)
    expect(o.weeks).toHaveLength(12)
    expect(o.weeks.at(-1)!.count).toBe(1)
    expect(o.weeks.at(-2)!.count).toBe(2)
    expect(o.perWeek).toBe(Math.round((5 / 8) * 10) / 10)
  })

  it('Serie zählt ab letzter Woche, wenn diese Woche noch leer ist', () => {
    expect(overallStats([summary(at(2026, 12, 3)), summary(at(2026, 11, 26))], 12, now).weekStreak).toBe(2)
    expect(overallStats([summary(at(2026, 11, 26))], 12, now).weekStreak).toBe(0)
    expect(overallStats([], 12, now).workouts).toBe(0)
  })
})

describe('Körperdaten', () => {
  let db: SzaneGymDB | undefined
  afterEach(async () => {
    await db?.delete()
    db = undefined
  })

  it('ein Eintrag pro Tag, leere Werte löschen', async () => {
    db = new SzaneGymDB(`test-${newId()}`)
    await saveBodyEntry(at(2026, 12, 1, 7), { weight: 82 }, db)
    await saveBodyEntry(at(2026, 12, 1, 21), { weight: 81.5, bodyFat: 15 }, db)
    await saveBodyEntry(at(2026, 11, 1), { weight: 84 }, db)
    let list = await bodyEntries(db)
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ date: dayStart(at(2026, 12, 1)), weight: 81.5, bodyFat: 15 })
    expect(weightChange(list, 30)).toBe(-2.5)
    await saveBodyEntry(at(2026, 11, 1), {}, db)
    list = await bodyEntries(db)
    expect(list).toHaveLength(1)
    expect(weightChange(list, 30)).toBeNull()
  })

  it('Muskelmasse wird gespeichert; ein Eintrag nur mit Muskelmasse bleibt bestehen', async () => {
    db = new SzaneGymDB(`test-${newId()}`)
    await saveBodyEntry(at(2026, 12, 2), { muscleMass: 38.4 }, db)
    await saveBodyEntry(at(2026, 12, 3), { weight: 80, muscleMass: 38.6 }, db)
    const list = await bodyEntries(db)
    expect(list).toHaveLength(2)
    expect(list[0]).toMatchObject({ weight: 80, muscleMass: 38.6 })
    expect(list[1]).toMatchObject({ muscleMass: 38.4 })
    await saveBodyEntry(at(2026, 12, 2), {}, db)
    expect(await bodyEntries(db)).toHaveLength(1)
  })

  it('Gewichtsvergleich zählt Kalendertage (auch über die Zeitumstellung)', () => {
    // 29.03.2026: Sommerzeit beginnt – die Woche davor hat nur 167 Stunden
    const list = [
      { id: 'b', date: dayStart(at(2026, 4, 1)), weight: 80, createdAt: 0 },
      { id: 'a', date: dayStart(at(2026, 3, 25)), weight: 81, createdAt: 0 },
    ]
    expect(weightChange(list, 7)).toBe(-1)
  })

  it('BMI', () => {
    expect(bmi(80, 180)).toBe(24.7)
  })
})

describe('Muskel-Map', () => {
  it('Status-Schwellen', async () => {
    const { muscleMapStatus } = await import('./stats')
    expect([0, 2, 4.5, 5, 9.5, 10, 20, 20.5].map(muscleMapStatus)).toEqual(['none', 'low', 'low', 'under', 'under', 'ok', 'ok', 'high'])
  })

  it('rollierendes Volumen: 7 Tage Summe, 28 Tage Wochenschnitt', async () => {
    const { rollingMuscleVolume } = await import('./stats')
    const db = new SzaneGymDB(`test-${newId()}`)
    try {
      const now = at(2026, 12, 9, 12)
      const ex = { id: 'ex1', key: 'k', name: 'Bank', primaryMuscle: 'chest', secondaryMuscles: ['triceps'], equipment: 'barbell', category: 'compound', type: 'weight_reps', isRecommended: false, isCustom: true, cue: '', defaultWeightStep: 2.5 } as const
      await db.exercises.add({ ...ex, secondaryMuscles: [...ex.secondaryMuscles] })
      const addWorkout = async (startedAt: number, sets: number) => {
        const w = { id: newId(), name: 'T', startedAt, endedAt: startedAt + 3_600_000, notes: '' }
        await db.workouts.add(w)
        const we = { id: newId(), workoutId: w.id, exerciseId: 'ex1', orderIndex: 0, notes: '' }
        await db.workoutExercises.add(we)
        for (let i = 0; i < sets; i++) {
          await db.workoutSets.add({ id: newId(), workoutExerciseId: we.id, orderIndex: i, setType: 'working', actualWeight: 60, actualReps: 8, completedAt: startedAt })
        }
        await db.workoutSets.add({ id: newId(), workoutExerciseId: we.id, orderIndex: 99, setType: 'warmup', actualWeight: 20, actualReps: 10, completedAt: startedAt })
      }
      await addWorkout(at(2026, 12, 8), 4) // in beiden Fenstern
      await addWorkout(at(2026, 11, 20), 8) // nur im 28-Tage-Fenster
      await addWorkout(at(2026, 10, 1), 10) // außerhalb
      const week = new Map((await rollingMuscleVolume(7, now, db)).map((v) => [v.muscle, v.sets]))
      expect(week.get('chest')).toBe(4)
      expect(week.get('triceps')).toBe(2)
      const month = new Map((await rollingMuscleVolume(28, now, db)).map((v) => [v.muscle, v.sets]))
      expect(month.get('chest')).toBe(3) // (4 + 8) / 4
      expect(month.get('triceps')).toBe(1.5)
    } finally {
      await db.delete()
    }
  })
})
