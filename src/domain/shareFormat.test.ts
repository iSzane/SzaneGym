import { gzipSync } from 'fflate'
import { describe, expect, it } from 'vitest'
import { freshDb } from '@/test/testDb'
import { createPlanFromTemplate } from './templates'
import {
  CODE_PREFIX,
  ImportError,
  decodePlanCode,
  encodePlanCode,
  exportPlan,
  importPlan,
  parseImport,
  planFileName,
  planFileToJson,
  planToReadableText,
  previewImport,
} from './shareFormat'
import { addDay, addExerciseToDay, createPlan, getDayExercises, getDays, nextPlanDay, updatePlanExercise } from '@/db/plans'
import { createCustomExercise } from '@/db/exercises'
import { setSetting } from '@/db/settings'

async function senderWithPlan() {
  const db = await freshDb()
  await setSetting('userName', 'Max', db)
  const plan = await createPlanFromTemplate('upper_lower', db)
  return { db, plan }
}

/** Vergleichbarer Inhalt eines Plans (ohne IDs) */
async function snapshot(db: Awaited<ReturnType<typeof freshDb>>, planId: string) {
  const out = []
  for (const d of await getDays(planId, db)) {
    const exs = []
    for (const pe of await getDayExercises(d.id, db)) {
      const ex = await db.exercises.get(pe.exerciseId)
      exs.push([ex!.key, pe.sets, pe.repMin, pe.repMax, pe.targetRir, pe.restSeconds, pe.weightStep, pe.startWeight ?? null, pe.notes])
    }
    out.push([d.name, exs])
  }
  return out
}

describe('Export', () => {
  it('enthält Autor, Plan und alle benutzten Übungen', async () => {
    const { db, plan } = await senderWithPlan()
    const file = await exportPlan(plan.id, { includeWeights: false }, db)
    expect(file).toMatchObject({ format: 'szanegym.plan', version: 1, author: 'Max', plan: { id: plan.id } })
    expect(file.plan.days).toHaveLength(4)
    const used = new Set(file.plan.days.flatMap((d) => d.exercises.map((e) => e.exerciseKey)))
    expect(new Set(file.exercises.map((e) => e.key))).toEqual(used)
    expect(planFileName(file)).toBe('Oberkorper-Unterkorper.szanegym')
  })

  it('Gewichte nur auf Wunsch', async () => {
    const { db, plan } = await senderWithPlan()
    const day = (await getDays(plan.id, db))[0]!
    const pe = (await getDayExercises(day.id, db))[0]!
    await updatePlanExercise(pe.id, { startWeight: 82.5 }, db)
    expect((await exportPlan(plan.id, { includeWeights: false }, db)).plan.days[0]!.exercises[0]!.weight).toBeNull()
    expect((await exportPlan(plan.id, { includeWeights: true }, db)).plan.days[0]!.exercises[0]!.weight).toBe(82.5)
  })

  it('lesbarer Text listet Tage und Übungen', async () => {
    const { db, plan } = await senderWithPlan()
    const text = planToReadableText(await exportPlan(plan.id, { includeWeights: false }, db))
    expect(text).toContain('*Oberkörper A*')
    expect(text).toContain('1. Bankdrücken (Langhantel) – 3 × 6–10 · 2:30 Pause')
    expect(text).toContain('von Max')
  })
})

describe('Code', () => {
  it('Hin- und Rückweg ist verlustfrei und kurz genug für WhatsApp', async () => {
    const { db, plan } = await senderWithPlan()
    const file = await exportPlan(plan.id, { includeWeights: true }, db)
    const code = encodePlanCode(file)
    expect(code.startsWith(CODE_PREFIX)).toBe(true)
    expect(code).toMatch(/^SZANEGYM:[A-Za-z0-9_-]+$/)
    expect(code.length).toBeLessThan(4000)
    expect(decodePlanCode(code)).toEqual(file)
  })

  it('findet den Code auch in einer Nachricht mit Umbrüchen', async () => {
    const { db, plan } = await senderWithPlan()
    const file = await exportPlan(plan.id, { includeWeights: false }, db)
    const code = encodePlanCode(file)
    const msg = `Hier mein Plan 💪\n${code.slice(0, 40)}\n${code.slice(40)}\n`
    expect(parseImport(msg)).toEqual(file)
  })

  it('findet den Code auch mit Umbrüchen UND Text in der nächsten Zeile', async () => {
    const { db, plan } = await senderWithPlan()
    const file = await exportPlan(plan.id, { includeWeights: false }, db)
    const code = encodePlanCode(file)
    expect(parseImport(`${code.slice(0, 50)}\n${code.slice(50)}\nViel Spass beim Training`)).toEqual(file)
    expect(parseImport(`${code}\nGruss`)).toEqual(file)
    expect(parseImport(`${code}\nTop`)).toEqual(file)
    expect(parseImport(`${code}\nViel Glück!`)).toEqual(file)
  })

  it('meldet beschädigte Codes verständlich', () => {
    expect(() => parseImport('SZANEGYM:abc')).toThrow(ImportError)
    expect(() => parseImport('Hallo')).toThrow('Kein SzaneGym-Code gefunden.')
  })
})

describe('Import', () => {
  it('Datei-Import ergibt denselben Plan beim Empfänger', async () => {
    const { db: sender, plan } = await senderWithPlan()
    const json = planFileToJson(await exportPlan(plan.id, { includeWeights: false }, sender))
    const receiver = await freshDb()
    const file = parseImport(json)
    const preview = await previewImport(file, receiver)
    expect(preview).toMatchObject({ dayCount: 4, exerciseCount: 25, existing: undefined, newExercises: [] })
    const imported = await importPlan(file, 'copy', receiver)
    expect(imported).toMatchObject({ id: plan.id, name: plan.name, importedFrom: 'Max' })
    expect(await snapshot(receiver, imported.id)).toEqual(await snapshot(sender, plan.id))
  })

  it('legt eigene Übungen des Absenders an und benutzt sie beim zweiten Import wieder', async () => {
    const sender = await freshDb()
    const custom = await createCustomExercise({ name: 'Hackenschmidt (Gym XY)', primaryMuscle: 'quads', equipment: 'machine', category: 'compound' }, sender)
    const plan = await createPlan('Beine', sender)
    const day = await addDay(plan.id, 'Beine', sender)
    await addExerciseToDay(day.id, custom, sender)
    const file = await exportPlan(plan.id, { includeWeights: false }, sender)

    const receiver = await freshDb()
    expect((await previewImport(file, receiver)).newExercises).toEqual(['Hackenschmidt (Gym XY)'])
    await importPlan(file, 'copy', receiver)
    await importPlan(file, 'copy', receiver)
    expect(await receiver.exercises.where('key').equals(custom.key).count()).toBe(1)
    expect(await receiver.plans.count()).toBe(2)
  })

  it('zweiter Import: Aktualisieren ersetzt, Kopie legt neuen Plan an', async () => {
    const { db: sender, plan } = await senderWithPlan()
    const receiver = await freshDb()
    await importPlan(await exportPlan(plan.id, { includeWeights: false }, sender), 'copy', receiver)

    // Absender ändert den Plan
    const day = (await getDays(plan.id, sender))[0]!
    const pe = (await getDayExercises(day.id, sender))[0]!
    await updatePlanExercise(pe.id, { sets: 4 }, sender)
    const v2 = await exportPlan(plan.id, { includeWeights: false }, sender)

    expect((await previewImport(v2, receiver)).existing?.id).toBe(plan.id)
    await importPlan(v2, 'update', receiver)
    expect(await receiver.plans.count()).toBe(1)
    expect(await snapshot(receiver, plan.id)).toEqual(await snapshot(sender, plan.id))
    expect(await receiver.planDays.count()).toBe(4)

    const copy = await importPlan(v2, 'copy', receiver)
    expect(copy.id).not.toBe(plan.id)
    expect(copy.name).toBe('Oberkörper / Unterkörper (von Max)')
  })

  it('Gewichte werden als Startgewicht übernommen', async () => {
    const { db: sender, plan } = await senderWithPlan()
    const day = (await getDays(plan.id, sender))[0]!
    await updatePlanExercise((await getDayExercises(day.id, sender))[0]!.id, { startWeight: 60 }, sender)
    const receiver = await freshDb()
    const imported = await importPlan(await exportPlan(plan.id, { includeWeights: true }, sender), 'copy', receiver)
    const rday = (await getDays(imported.id, receiver))[0]!
    expect((await getDayExercises(rday.id, receiver))[0]!.startWeight).toBe(60)
  })

  it('lehnt fremde, kaputte und zu neue Dateien ab', async () => {
    const { db, plan } = await senderWithPlan()
    const file = await exportPlan(plan.id, { includeWeights: false }, db)
    expect(() => parseImport('{kaputt')).toThrow('beschädigt')
    expect(() => parseImport(JSON.stringify({ format: 'other' }))).toThrow('kein SzaneGym-Plan')
    expect(() => parseImport(JSON.stringify({ ...file, version: 99 }))).toThrow('neueren App-Version')
    expect(() => parseImport(JSON.stringify({ ...file, exercises: [] }))).toThrow('Unbekannte Übung')
  })
})

describe('Plan aktualisieren per Import', () => {
  it('behält Tage, Tagesrotation und Gerätezuordnungen; entfernt überzählige Tage', async () => {
    const { addCustomMachine } = await import('@/db/machines')
    const { completeSet, finishWorkout, getExerciseSets, startWorkout } = await import('@/db/workouts')
    const db = await freshDb()
    const plan = await createPlan('P', db)
    const a = await addDay(plan.id, 'A', db)
    await addDay(plan.id, 'B', db)
    await addDay(plan.id, 'C', db)
    const lat = (await db.exercises.where('key').equals('lat_pulldown').first())!
    await addExerciseToDay(a.id, lat, db)
    const [pe] = await getDayExercises(a.id, db)
    const m = await addCustomMachine('Latzug', 'selectorized', db)
    await db.planExercises.update(pe!.id, { machineId: m.id })
    const w = await startWorkout(a.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    const [s] = await getExerciseSets(we!.id, db)
    await completeSet(s!.id, { weight: 50, reps: 10 }, db)
    await finishWorkout(w.id, db)

    // Absender hat Tag C gestrichen und Tag A umbenannt
    const file = await exportPlan(plan.id, { includeWeights: false }, db)
    file.plan.days = file.plan.days.slice(0, 2)
    file.plan.days[0]!.name = 'A neu'
    await importPlan(file, 'update', db)

    const days = await getDays(plan.id, db)
    expect(days.map((d) => [d.id, d.name])).toEqual([[a.id, 'A neu'], [days[1]!.id, 'B']])
    expect((await nextPlanDay(plan.id, db))?.name).toBe('B')
    const [after] = await getDayExercises(a.id, db)
    expect(after!.id).toBe(pe!.id)
    expect(after!.machineId).toBe(m.id)
    expect(await db.planDays.count()).toBe(2)
  })
})

describe('Schutz vor aufgeblähten Codes', () => {
  it('lehnt einen kleinen Code ab, der sich auf viele MB entpacken würde', () => {
    const bomb = CODE_PREFIX + Buffer.from(gzipSync(new Uint8Array(30_000_000), { level: 9 })).toString('base64url')
    expect(bomb.length).toBeLessThan(60_000)
    const before = performance.now()
    expect(() => decodePlanCode(bomb)).toThrow(ImportError)
    expect(performance.now() - before).toBeLessThan(500)
  })
})
