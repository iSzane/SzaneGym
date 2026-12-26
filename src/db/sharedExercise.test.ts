// Gewicht, Schritt und Gerät gehören zur Übung und gelten an allen Trainingstagen
import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import type { SzaneGymDB } from './db'
import { addCustomMachine, updateMachine } from './machines'
import { addDay, addExerciseToDay, createPlan, updatePlanExercise } from './plans'
import { assignMachineAndSync, completeSet, exerciseHistory, finishWorkout, getExerciseSets, planDaySuggestions, startWorkout, syncPlanStartWeights } from './workouts'

const DAY = 24 * 60 * 60_000

async function setup() {
  const db = await freshDb()
  const plan = await createPlan('P', db)
  const ex = (await db.exercises.where('key').equals('chest_press_machine').first())!
  const [a, b] = [await addDay(plan.id, 'OK A', db), await addDay(plan.id, 'OK B', db)]
  const [peA, peB] = [await addExerciseToDay(a.id, ex, db), await addExerciseToDay(b.id, ex, db)]
  await updatePlanExercise(peA.id, { sets: 3, repMin: 6, repMax: 10 }, db)
  await updatePlanExercise(peB.id, { sets: 3, repMin: 8, repMax: 12 }, db)
  const pe = async (id: string) => (await db.planExercises.get(id))!
  return { db, ex, a, b, peA, peB, pe }
}

async function train(db: SzaneGymDB, dayId: string, done: [number, number][], daysAgo: number) {
  const w = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
  const sets = (await getExerciseSets(we!.id, db)).filter((s) => s.setType === 'working')
  for (const [i, [weight, reps]] of done.entries()) await completeSet(sets[i]!.id, { weight, reps }, db)
  await finishWorkout(w.id, db)
  const at = Date.now() - daysAgo * DAY
  await db.workouts.update(w.id, { startedAt: at, endedAt: at + 1000 })
  await syncPlanStartWeights([we!.exerciseId], db)
}
const next = async (db: SzaneGymDB, dayId: string) => (await planDaySuggestions(dayId, db))[0]!.suggestion

describe('Übungswerte gelten an allen Trainingstagen', () => {
  it('Steigerung am B-Tag gilt auch am A-Tag', async () => {
    const { db, a, b, peA, peB, pe } = await setup()
    await train(db, a.id, [[48, 8], [48, 8], [48, 7]], 5)
    await train(db, b.id, [[48, 10], [48, 9], [50, 8]], 2)
    expect((await next(db, a.id)).weight).toBe(50)
    expect((await next(db, b.id)).weight).toBe(50)
    expect([(await pe(peA.id)).startWeight, (await pe(peB.id)).startWeight]).toEqual([50, 50])
  })

  it('Gewicht, Schritt und Gerät werden übertragen, Sätze und Wdh. nicht', async () => {
    const { db, peA, peB, pe } = await setup()
    const m = await addCustomMachine('Presse', 'selectorized', db)
    await updatePlanExercise(peA.id, { startWeight: 62, startWeightSetAt: 5, weightStep: 4, machineId: m.id, sets: 5, restSeconds: 200, warmupSets: 2 }, db)
    const other = await pe(peB.id)
    expect(other).toMatchObject({ startWeight: 62, startWeightSetAt: 5, weightStep: 4, machineId: m.id, sets: 3, repMin: 8, repMax: 12 })
    expect(other.restSeconds).not.toBe(200)
    expect(other.warmupSets).toBeUndefined()
  })

  it('getrennte Wdh.-Bereiche (5–6 schwer, 12–15 leicht) behalten eigene Gewichte', async () => {
    const { db, a, b, peA, peB, pe } = await setup()
    await updatePlanExercise(peA.id, { repMin: 5, repMax: 6 }, db)
    await updatePlanExercise(peB.id, { repMin: 12, repMax: 15 }, db)
    await train(db, a.id, [[80, 5], [80, 5], [80, 5]], 5)
    // Am leichten Tag noch nie gemacht: umgerechnet statt 80 kg
    const first = await next(db, b.id)
    expect(first.type).toBe('first')
    expect(first.weight).toBeLessThan(65)
    await train(db, b.id, [[55, 13], [55, 12], [55, 12]], 2)
    expect((await pe(peA.id)).startWeight).toBe(80)
    expect((await pe(peB.id)).startWeight).toBe(55)
  })

  it('jedes Gerät führt sein eigenes Gewicht', async () => {
    const { db, a, b, peA, pe } = await setup()
    const [m1, m2] = [await addCustomMachine('M1', 'selectorized', db), await addCustomMachine('M2', 'selectorized', db)]
    for (const m of [m1, m2]) await updateMachine(m.id, { weights: [10, 20, 30, 40, 50, 60] }, db)
    // Training vor der Gerätezuordnung zählt für das zuerst zugeordnete Gerät
    await train(db, a.id, [[50, 8], [50, 8], [50, 8]], 9)
    await assignMachineAndSync(peA.id, m1.id, db)
    expect((await next(db, b.id)).weight).toBe(50)
    await train(db, a.id, [[50, 9], [50, 8], [50, 8]], 7)
    await assignMachineAndSync(peA.id, m2.id, db)
    expect((await next(db, a.id)).type).toBe('first')
    expect((await pe(peA.id)).startWeight).toBeUndefined()
    await train(db, a.id, [[30, 8], [30, 8], [30, 8]], 3)
    expect((await next(db, b.id)).weight).toBe(30)
    await assignMachineAndSync(peA.id, m1.id, db)
    expect((await next(db, a.id)).weight).toBe(50)
  })

  it('Altbestand: fehlendes Gerät und neuestes Handgewicht werden beim Start übernommen', async () => {
    const { db, peA, peB, pe } = await setup()
    const m = await addCustomMachine('M', 'selectorized', db)
    await db.planExercises.update(peA.id, { machineId: m.id, startWeight: 40, startWeightSetAt: 10 })
    await db.planExercises.update(peB.id, { startWeight: 45, startWeightSetAt: 20 })
    await syncPlanStartWeights(undefined, db)
    expect(await pe(peA.id)).toMatchObject({ machineId: m.id, startWeight: 45 })
    expect(await pe(peB.id)).toMatchObject({ machineId: m.id, startWeight: 45 })
  })

  it('Verlauf lässt sich auf einen Trainingstag einschränken', async () => {
    const { db, ex, a, b } = await setup()
    await train(db, a.id, [[48, 8]], 5)
    await train(db, b.id, [[50, 8]], 2)
    expect((await exerciseHistory(ex.id, db, { limit: 1 }))[0]!.sets[0]!.weight).toBe(50)
    expect((await exerciseHistory(ex.id, db, { limit: 1, planDayId: a.id }))[0]!.sets[0]!.weight).toBe(48)
  })
})
