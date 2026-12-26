// Satzgewichte, wieder geöffnete Sätze, vergessenes Beenden, Übung tauschen
import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from '@/domain/templates'
import { getDayExercises, getDays, swapPlanExercise, updatePlanExercise } from './plans'
import type { SzaneGymDB } from './db'
import type { PlanExercise, SetPlan } from './types'
import { acceptSuggestion, completeSet, dismissSuggestion, finishWorkout, getExerciseSets, nextSuggestions, openSetValues, planDaySuggestions, reopenSet, startWorkout, syncPlanStartWeights } from './workouts'

const HOUR = 60 * 60_000
const plan = (weight?: number, repMin = 8, repMax = 10): SetPlan => ({ repMin, repMax, ...(weight != null ? { weight } : {}) })

async function setup(changes: Partial<PlanExercise>) {
  const db = await freshDb()
  const p = await createPlanFromTemplate('ok_uk_v_form', db)
  const [day] = await getDays(p.id, db)
  const [pe] = await getDayExercises(day!.id, db)
  await updatePlanExercise(pe!.id, { sets: 3, repMin: 8, repMax: 10, weightStep: 2.5, startWeight: 50, warmupSets: 0, machineId: undefined, ...changes }, db)
  return { db, dayId: day!.id, peId: pe!.id }
}

async function start(db: SzaneGymDB, dayId: string) {
  const workout = await startWorkout(dayId, db)
  const [we] = await db.workoutExercises.where('workoutId').equals(workout.id).sortBy('orderIndex')
  return { workout, weId: we!.id, sets: () => getExerciseSets(we!.id, db) }
}

/** Training mit den angegebenen Sätzen; danach in die Vergangenheit verschoben, damit die Reihenfolge stimmt */
async function train(db: SzaneGymDB, dayId: string, done: [number, number][], daysAgo: number) {
  const t = await start(db, dayId)
  for (const [i, s] of (await t.sets()).entries()) if (done[i]) await completeSet(s.id, { weight: done[i][0], reps: done[i][1] }, db)
  await finishWorkout(t.workout.id, db)
  const at = Date.now() - daysAgo * 24 * HOUR
  await db.workouts.update(t.workout.id, { startedAt: at, endedAt: at + HOUR })
  return t
}
const targets = async (t: { sets: () => ReturnType<typeof getExerciseSets> }) => (await t.sets()).map((s) => [s.targetWeight, s.targetReps])

describe('Unterschiedliche Gewichte je Satz', () => {
  it('mehr Gewicht in Satz 1 lässt die anderen Satzgewichte stehen', async () => {
    const { db, dayId } = await setup({ setPlans: [plan(100), plan(90), plan(80)] })
    const t = await start(db, dayId)
    await completeSet((await t.sets())[0]!.id, { weight: 102.5, reps: 8 }, db)
    expect((await t.sets()).map((s) => s.targetWeight)).toEqual([100, 90, 80])
  })

  it('bei gleichem Gewicht wird es weiter übernommen, auch bei einer Korrektur', async () => {
    const { db, dayId } = await setup({})
    const t = await start(db, dayId)
    const first = (await t.sets())[0]!
    await completeSet(first.id, { weight: 55, reps: 8 }, db)
    expect((await t.sets()).slice(1).map((s) => s.targetWeight)).toEqual([55, 55])
    await reopenSet(first.id, db)
    await completeSet(first.id, { weight: 52.5, reps: 8 }, db)
    expect((await t.sets()).slice(1).map((s) => s.targetWeight)).toEqual([52.5, 52.5])
  })

  it('Vorschlag verwerfen und wieder übernehmen lässt einen fest vorgegebenen Satz in Ruhe', async () => {
    const { db, dayId } = await setup({ repMax: 15, setPlans: [plan(), plan(), plan(40, 12, 15)] })
    await train(db, dayId, [[50, 10], [50, 10], [40, 15]], 3)
    const t = await start(db, dayId)
    const before = await targets(t)
    expect(before.map((s) => s[0])).toEqual([52.5, 52.5, 40])
    await dismissSuggestion(t.weId, db)
    expect(await targets(t)).toEqual([[50, 11], [50, 11], [40, 15]])
    await acceptSuggestion(t.weId, db)
    expect(await targets(t)).toEqual(before)
  })
})

describe('Pro Satz anpassen', () => {
  it('ohne feste Gewichte steigert die App weiter', async () => {
    const { db, dayId } = await setup({ setPlans: [plan(), plan(), plan()] })
    await train(db, dayId, [[50, 10], [50, 10], [50, 10]], 3)
    expect((await (await start(db, dayId)).sets()).map((x) => x.targetWeight)).toEqual([52.5, 52.5, 52.5])
  })

  it('sind alle Gewichte fest, wird keine Steigerung angekündigt, die nicht kommt', async () => {
    const { db, dayId } = await setup({ setPlans: [plan(50), plan(50), plan(50)] })
    const t = await train(db, dayId, [[50, 10], [50, 10], [50, 10]], 0)
    const [day] = await planDaySuggestions(dayId, db)
    expect(day!.suggestion).toMatchObject({ type: 'hold', weight: 50 })
    const weIds = (await nextSuggestions(t.workout.id, db)).map((n) => JSON.stringify(n))
    expect(weIds.some((n) => n.includes(t.weId))).toBe(false)
  })
})

describe('Wieder geöffneter Satz', () => {
  it('behält sein Ergebnis; eine neue Eingabe geht vor', async () => {
    const { db, dayId } = await setup({})
    const t = await start(db, dayId)
    const id = (await t.sets())[0]!.id
    await completeSet(id, { weight: 60, reps: 9 }, db)
    await reopenSet(id, db)
    const s = (await t.sets())[0]!
    expect(openSetValues(s)).toMatchObject({ weight: 60, reps: 9, entered: true })
    expect(openSetValues({ ...s, draftReps: 7 })).toMatchObject({ weight: 60, reps: 7 })
    expect(openSetValues((await t.sets())[1]!).entered).toBe(false)
  })
})

describe('Beenden vergessen', () => {
  async function finishLater(hours: number) {
    const { db, dayId } = await setup({})
    const t = await start(db, dayId)
    const id = (await t.sets())[0]!.id
    await completeSet(id, { weight: 50, reps: 8 }, db)
    const lastSet = Date.now() - hours * HOUR
    await db.workouts.update(t.workout.id, { startedAt: lastSet - HOUR })
    await db.workoutSets.update(id, { completedAt: lastSet })
    const result = await finishWorkout(t.workout.id, db)
    return { result, lastSet, endedAt: (await db.workouts.get(t.workout.id))!.endedAt! }
  }
  it('nach über einer Stunde endet das Training beim letzten Satz', async () => {
    const { result, lastSet, endedAt } = await finishLater(20)
    expect(endedAt).toBe(lastSet)
    expect(result!.correctedEnd).toBe(lastSet)
  })
  it('kurz danach (z. B. Dehnen) bleibt es beim echten Ende', async () => {
    const { result, lastSet, endedAt } = await finishLater(0.5)
    expect(endedAt).toBeGreaterThan(lastSet)
    expect(result!.correctedEnd).toBeUndefined()
  })
})

describe('Übung im Plan tauschen', () => {
  it('schon trainierte Übung bekommt sofort wieder ihr Gewicht', async () => {
    const { db, dayId, peId } = await setup({})
    await train(db, dayId, [[60, 9], [60, 9], [60, 9]], 3)
    const pe = (await db.planExercises.get(peId))!
    const old = (await db.exercises.get(pe.exerciseId))!
    // Andere Übung mit eigenem Handgewicht, danach zurückgetauscht
    const other = (await db.exercises.filter((e) => e.id !== old.id && e.equipment === 'dumbbell').first())!
    await swapPlanExercise(peId, other, db)
    await updatePlanExercise(peId, { startWeight: 30, startWeightSetAt: Date.now() }, db)
    await swapPlanExercise(peId, old, db)
    await syncPlanStartWeights([old.id], db)
    expect((await db.planExercises.get(peId))!.startWeight).toBe(60)
  })
})
