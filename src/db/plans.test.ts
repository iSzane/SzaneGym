import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import {
  addDay,
  addExerciseToDay,
  createPlan,
  deleteDay,
  deletePlan,
  duplicatePlan,
  getDayExercises,
  getDays,
  nextPlanDay,
  removePlanExercise,
  reorderDayExercises,
} from './plans'
import { getSettings } from './settings'
import { TEMPLATES, createPlanFromTemplate, ensureDefaultPlan } from '@/domain/templates'
import { BUILTIN_EXERCISES } from './seed/exercises'

const ex = (key: string) => BUILTIN_EXERCISES.find((e) => e.key === key)!

describe('Pläne', () => {
  it('erster Plan wird automatisch aktiv', async () => {
    const db = await freshDb()
    const a = await createPlan('A', db)
    await createPlan('B', db)
    expect((await getSettings(db)).activePlanId).toBe(a.id)
  })

  it('neue Übung bekommt Standardwerte je Kategorie', async () => {
    const db = await freshDb()
    const plan = await createPlan('A', db)
    const day = await addDay(plan.id, 'Tag 1', db)
    const compound = await addExerciseToDay(day.id, ex('bench_press_barbell'), db)
    const iso = await addExerciseToDay(day.id, ex('cable_lateral_raise'), db)
    expect(compound).toMatchObject({ sets: 3, repMin: 6, repMax: 12, targetRir: 1, restSeconds: 150, weightStep: 2.5, progressionTrigger: 'majority' })
    expect(iso.restSeconds).toBe(90)
    expect(iso.orderIndex).toBe(1)
  })

  it('Reihenfolge ändern und Löschen hält orderIndex lückenlos', async () => {
    const db = await freshDb()
    const plan = await createPlan('A', db)
    const day = await addDay(plan.id, 'Tag 1', db)
    const a = await addExerciseToDay(day.id, ex('squat_barbell'), db)
    const b = await addExerciseToDay(day.id, ex('leg_press'), db)
    const c = await addExerciseToDay(day.id, ex('leg_extension'), db)
    await reorderDayExercises(day.id, [c.id, a.id, b.id], db)
    expect((await getDayExercises(day.id, db)).map((e) => e.id)).toEqual([c.id, a.id, b.id])
    await removePlanExercise(a.id, db)
    expect((await getDayExercises(day.id, db)).map((e) => [e.id, e.orderIndex])).toEqual([
      [c.id, 0],
      [b.id, 1],
    ])
  })

  it('Tag löschen entfernt seine Übungen und nummeriert neu', async () => {
    const db = await freshDb()
    const plan = await createPlan('A', db)
    const d1 = await addDay(plan.id, 'A', db)
    const d2 = await addDay(plan.id, 'B', db)
    await addExerciseToDay(d1.id, ex('squat_barbell'), db)
    await deleteDay(d1.id, db)
    expect(await db.planExercises.count()).toBe(0)
    expect((await getDays(plan.id, db)).map((d) => [d.id, d.orderIndex])).toEqual([[d2.id, 0]])
  })

  it('Duplizieren kopiert alles, Löschen räumt auf und wechselt den aktiven Plan', async () => {
    const db = await freshDb()
    const plan = await createPlanFromTemplate('upper_lower', db)
    const copy = await duplicatePlan(plan.id, db)
    expect(copy.name).toBe('Oberkörper / Unterkörper (Kopie)')
    expect((await getDays(copy.id, db)).length).toBe(4)
    await deletePlan(plan.id, db)
    expect(await db.planDays.where('planId').equals(plan.id).count()).toBe(0)
    expect((await getSettings(db)).activePlanId).toBe(copy.id)
  })

  it('nächster Trainingstag folgt auf den zuletzt trainierten', async () => {
    const db = await freshDb()
    const plan = await createPlanFromTemplate('full_body', db)
    const [a, b] = await getDays(plan.id, db)
    expect((await nextPlanDay(plan.id, db))?.id).toBe(a!.id)
    await db.workouts.add({ id: 'w1', planDayId: a!.id, name: a!.name, startedAt: 1, endedAt: 2, notes: '' })
    expect((await nextPlanDay(plan.id, db))?.id).toBe(b!.id)
    await db.workouts.add({ id: 'w2', planDayId: b!.id, name: b!.name, startedAt: 3, endedAt: 4, notes: '' })
    expect((await nextPlanDay(plan.id, db))?.id).toBe(a!.id)
  })
})

describe('Vorlagen', () => {
  it('benutzen nur existierende Übungen', () => {
    const keys = new Set(BUILTIN_EXERCISES.map((e) => e.key))
    for (const t of TEMPLATES) for (const d of t.days) for (const [key] of d.exercises) expect(keys, `${t.id}: ${key}`).toContain(key)
  })

  it('erzeugen vollständige Pläne mit eindeutigem Namen', async () => {
    const db = await freshDb()
    const p1 = await createPlanFromTemplate('ppl', db)
    const p2 = await createPlanFromTemplate('ppl', db)
    expect(p2.name).toBe(`${p1.name} 2`)
    const days = await getDays(p1.id, db)
    expect(days.map((d) => d.name)).toEqual(['Push', 'Pull', 'Beine'])
    expect((await getDayExercises(days[0]!.id, db))[0]).toMatchObject({ sets: 3, repMin: 6, repMax: 10 })
  })
})

describe('Standardplan beim ersten Start', () => {
  it('wird einmal angelegt und aktiviert', async () => {
    const db = await freshDb()
    await ensureDefaultPlan(db)
    await ensureDefaultPlan(db)
    const plans = await db.plans.toArray()
    expect(plans.map((p) => p.name)).toEqual(['OK / UK'])
    expect((await getSettings(db)).activePlanId).toBe(plans[0]!.id)
    const days = await getDays(plans[0]!.id, db)
    expect(days.map((d) => d.name)).toEqual(['A Tag', 'B Tag', 'UK'])
    expect(await Promise.all(days.map(async (d) => (await getDayExercises(d.id, db)).length))).toEqual([11, 9, 8])
    // Gelöscht bleibt gelöscht
    await db.plans.clear()
    await ensureDefaultPlan(db)
    expect(await db.plans.count()).toBe(0)
  })

  it('nicht, wenn es schon Pläne gibt', async () => {
    const db = await freshDb()
    await createPlan('Eigener Plan', db)
    await ensureDefaultPlan(db)
    expect((await db.plans.toArray()).map((p) => p.name)).toEqual(['Eigener Plan'])
  })
})
