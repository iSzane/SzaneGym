import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import {
  addDay,
  addExerciseToDay,
  copyDay,
  createPlan,
  deleteDay,
  deletePlan,
  duplicatePlan,
  getDayExercises,
  getDays,
  nextPlanDay,
  removePlanExercise,
  reorderDayExercises,
  swapPlanExercise,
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

  it('Trainingstag kopieren: im selben Plan mit „(Kopie)“, in einem anderen Plan mit Kürzel/Farbe', async () => {
    const db = await freshDb()
    const p1 = await createPlan('P1', db)
    const p2 = await createPlan('P2', db)
    const day = await addDay(p1.id, 'A Tag', db)
    await db.planDays.update(day.id, { shortLabel: 'AT', labelColor: '#60a5fa' })
    const a = await addExerciseToDay(day.id, ex('squat_barbell'), db)
    await addExerciseToDay(day.id, ex('leg_press'), db)
    await db.planExercises.update(a.id, { sets: 5, startWeight: 60 })

    const same = await copyDay(day.id, p1.id, db)
    expect(same).toMatchObject({ planId: p1.id, name: 'A Tag (Kopie)', orderIndex: 1 })
    expect(same.shortLabel).toBeUndefined()
    expect(same.labelColor).toBeUndefined()
    const again = await copyDay(day.id, p1.id, db)
    expect(again.name).toBe('A Tag (Kopie) 2')

    const other = await copyDay(day.id, p2.id, db)
    expect(other).toMatchObject({ planId: p2.id, name: 'A Tag', shortLabel: 'AT', labelColor: '#60a5fa', orderIndex: 0 })
    const copied = await getDayExercises(other.id, db)
    expect(copied.map((e) => [e.exerciseId, e.orderIndex])).toEqual([[a.exerciseId, 0], [ex('leg_press').id, 1]].map(([id, i]) => [id, i]))
    expect(copied[0]).toMatchObject({ sets: 5, startWeight: 60 })
    expect(copied[0]!.id).not.toBe(a.id)
    // Original bleibt unverändert
    expect(await getDayExercises(day.id, db)).toHaveLength(2)
    expect((await copyDay(day.id, p2.id, db)).name).toBe('A Tag 2')
  })

  it('Übung tauschen behält Platz, Sätze und Bereich, setzt Gewicht/Notiz/Schritt zurück', async () => {
    const db = await freshDb()
    await db.exercises.bulkPut([ex('cable_lateral_raise'), ex('machine_lateral_raise'), ex('plank'), ex('leg_extension')])
    const plan = await createPlan('A', db)
    const day = await addDay(plan.id, 'Tag', db)
    const first = await addExerciseToDay(day.id, ex('leg_extension'), db)
    const cable = await addExerciseToDay(day.id, ex('cable_lateral_raise'), db)
    await db.planExercises.update(cable.id, {
      sets: 4,
      repMin: 10,
      repMax: 15,
      restSeconds: 75,
      warmupSets: 1,
      startWeight: 12.5,
      weightStep: 1.25,
      notes: 'Stufe 3',
      setPlans: [{ repMin: 10, repMax: 15, weight: 12.5 }, { repMin: 8, repMax: 12, weight: 10 }],
    })
    const swapped = await swapPlanExercise(cable.id, ex('machine_lateral_raise'), db)
    expect(swapped).toMatchObject({ id: cable.id, exerciseId: ex('machine_lateral_raise').id, orderIndex: 1, sets: 4, repMin: 10, repMax: 15, restSeconds: 75, warmupSets: 1, notes: '' })
    expect(swapped.startWeight).toBeUndefined()
    expect(swapped.weightStep).toBe(ex('machine_lateral_raise').defaultWeightStep)
    expect(swapped.setPlans).toEqual([{ repMin: 10, repMax: 15 }, { repMin: 8, repMax: 12 }])
    expect((await getDayExercises(day.id, db)).map((e) => e.id)).toEqual([first.id, cable.id])

    // Wiederholungen → Halten: komplett Standardwerte der neuen Übung
    const plank = await swapPlanExercise(cable.id, ex('plank'), db)
    expect(plank).toMatchObject({ id: cable.id, exerciseId: ex('plank').id, orderIndex: 1, sets: 3, repMin: 30, repMax: 60 })
    expect(plank.setPlans).toBeUndefined()
    expect(plank.warmupSets).toBeUndefined()
    expect(await db.planExercises.count()).toBe(2)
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
