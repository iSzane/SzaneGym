import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { muscleSources, rollingMuscleVolume } from './stats'
import type { Exercise, Workout, WorkoutExercise, WorkoutSet } from './types'

const DAY = 86_400_000
const NOW = new Date(2026, 11, 11, 18).getTime()

async function setup() {
  const db = await freshDb()
  const ex = (id: string, name: string, primaryMuscle: string, secondaryMuscles: string[]) =>
    ({ id, name, primaryMuscle, secondaryMuscles, isCustom: true }) as unknown as Exercise
  await db.exercises.bulkAdd([ex('bench', 'Bankdrücken', 'chest', ['triceps']), ex('fly', 'Butterfly', 'chest', []), ex('push', 'Pushdowns', 'triceps', [])])
  let n = 0
  const workout = async (name: string, daysAgo: number, items: [string, number, number?][]) => {
    const w = { id: `w${++n}`, name, startedAt: NOW - daysAgo * DAY, endedAt: NOW - daysAgo * DAY + 3_600_000 } as Workout
    await db.workouts.add(w)
    for (const [exerciseId, done, open = 0] of items) {
      const we = { id: `${w.id}-${exerciseId}`, workoutId: w.id, exerciseId, orderIndex: 0 } as WorkoutExercise
      await db.workoutExercises.add(we)
      for (let i = 0; i < done + open; i++)
        await db.workoutSets.add({ id: `${we.id}-${i}`, workoutExerciseId: we.id, orderIndex: i, setType: 'working', ...(i < done ? { completedAt: w.startedAt } : {}) } as WorkoutSet)
    }
  }
  await workout('OK A', 2, [['bench', 3], ['push', 2]])
  await workout('OK B', 5, [['bench', 2, 1], ['fly', 3]])
  await workout('OK A', 9, [['bench', 3]])
  return db
}

describe('Muskel-Map: woher kommen die Sätze?', () => {
  it('7 Tage: je Übung Sätze, Trainingstage, Hilfsmuskel halb – Summe = Wert der Map', async () => {
    const db = await setup()
    const chest = await muscleSources('chest', 7, NOW, db)
    expect(chest).toEqual([
      { exerciseId: 'bench', name: 'Bankdrücken', primary: true, sets: 5, value: 5, workouts: [{ name: 'OK A', count: 1 }, { name: 'OK B', count: 1 }] },
      { exerciseId: 'fly', name: 'Butterfly', primary: true, sets: 3, value: 3, workouts: [{ name: 'OK B', count: 1 }] },
    ])
    const triceps = await muscleSources('triceps', 7, NOW, db)
    expect(triceps.map((s) => [s.name, s.primary, s.value])).toEqual([
      ['Pushdowns', true, 2],
      ['Bankdrücken', false, 2.5],
    ])
    const map = await rollingMuscleVolume(7, NOW, db)
    for (const m of ['chest', 'triceps'] as const) {
      const sum = (await muscleSources(m, 7, NOW, db)).reduce((a, s) => a + s.value, 0)
      expect(sum).toBeCloseTo(map.find((v) => v.muscle === m)!.sets)
    }
  })

  it('4 Wochen: Ø pro Woche, gleicher Trainingstag zusammengefasst', async () => {
    const db = await setup()
    const [bench] = await muscleSources('chest', 28, NOW, db)
    expect(bench).toMatchObject({ name: 'Bankdrücken', sets: 8, value: 2, workouts: [{ name: 'OK A', count: 2 }, { name: 'OK B', count: 1 }] })
    expect(await muscleSources('quads', 28, NOW, db)).toEqual([])
  })
})
