import { describe, expect, it } from 'vitest'
import { exportBackup, parseBackup, restoreBackup } from '@/domain/backup'
import { freshDb } from '@/test/testDb'
import { addCatalogMachine, addCustomMachine, BUNDLED_CATALOG, deleteMachine, loadCatalog, parseCatalog, refreshCatalog, updateMachine } from './machines'
import { addDay, addExerciseToDay, createPlan, getDayExercises, swapPlanExercise } from './plans'
import { BUILTIN_EXERCISES } from './seed/exercises'
import { completeSet, finishWorkout, getExerciseSets, nextSuggestions, planDaySuggestions, startWorkout } from './workouts'
import { workoutSummaries } from './stats'

const ex = (key: string) => BUILTIN_EXERCISES.find((e) => e.key === key)!

describe('Gerätekatalog', () => {
  it('eingebauter Katalog ist gültig und verweist nur auf vorhandene Übungen', () => {
    const keys = new Set(BUILTIN_EXERCISES.map((e) => e.key))
    expect(BUNDLED_CATALOG.machines.length).toBeGreaterThan(10)
    const catalogKeys = BUNDLED_CATALOG.machines.map((m) => m.key)
    expect(new Set(catalogKeys).size).toBe(catalogKeys.length)
    for (const m of BUNDLED_CATALOG.machines) for (const k of m.exerciseKeys) expect(keys.has(k), `${m.key} → ${k}`).toBe(true)
  })

  it('lehnt fremde Formate ab; Online-Katalog wird nur bei neuerer Version genutzt', async () => {
    expect(parseCatalog({ foo: 1 })).toBeNull()
    const store = new Map<string, string>()
    const storage = { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => void store.set(k, v) }
    expect(loadCatalog(storage)).toBe(BUNDLED_CATALOG)
    const online = { version: BUNDLED_CATALOG.version + 1, machines: [{ key: 'x', name: 'X', brand: 'B', kind: 'other', exerciseKeys: [] }] }
    const fetchFn = (async () => ({ ok: true, status: 200, json: async () => online })) as unknown as typeof fetch
    expect((await refreshCatalog(fetchFn, storage)).machines).toHaveLength(1)
    expect(loadCatalog(storage).machines[0]!.key).toBe('x')
    store.set('szanegym.machineCatalog', '{kaputt')
    expect(loadCatalog(storage)).toBe(BUNDLED_CATALOG)
    await expect(refreshCatalog((async () => ({ ok: false, status: 404 })) as unknown as typeof fetch, storage)).rejects.toThrow()
  })

  it('Katalog-Gerät hinzufügen: einmalig, ohne erfundene Stufen', async () => {
    const db = await freshDb()
    const entry = BUNDLED_CATALOG.machines[0]!
    const a = await addCatalogMachine(entry, db)
    const b = await addCatalogMachine(entry, db)
    expect(b.id).toBe(a.id)
    expect(await db.machines.count()).toBe(1)
    expect(a.weights).toEqual([])
  })

  it('Stufen werden sortiert gespeichert; Löschen entfernt nur die Verknüpfung', async () => {
    const db = await freshDb()
    const m = await addCustomMachine('Brustpresse', 'selectorized', db)
    await updateMachine(m.id, { weights: [60, 40, 50, 50] }, db)
    expect((await db.machines.get(m.id))!.weights).toEqual([40, 50, 60])

    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'A', db)
    const pe = await addExerciseToDay(day.id, ex('chest_press_machine'), db)
    await db.planExercises.update(pe.id, { machineId: m.id })
    await deleteMachine(m.id, db)
    expect(await db.machines.count()).toBe(0)
    const [after] = await getDayExercises(day.id, db)
    expect(after!.machineId).toBeUndefined()
    expect(after!.exerciseId).toBe(pe.exerciseId)
  })

  it('Übung tauschen löst die Geräte-Zuordnung', async () => {
    const db = await freshDb()
    const m = await addCustomMachine('G', 'selectorized', db)
    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'A', db)
    const pe = await addExerciseToDay(day.id, ex('chest_press_machine'), db)
    await db.planExercises.update(pe.id, { machineId: m.id })
    const swapped = await swapPlanExercise(pe.id, ex('incline_press_machine'), db)
    expect(swapped.machineId).toBeUndefined()
  })

  it('Trainingsvorschlag nutzt die Stufen des Geräts', async () => {
    const db = await freshDb()
    const m = await addCustomMachine('Presse', 'selectorized', db)
    await updateMachine(m.id, { weights: [40, 50, 60, 70] }, db)
    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'A', db)
    const pe = await addExerciseToDay(day.id, ex('chest_press_machine'), db)
    await db.planExercises.update(pe.id, { machineId: m.id, startWeight: 50, repMin: 8, repMax: 12, sets: 2 })
    const [first] = await planDaySuggestions(day.id, db)
    expect(first!.suggestion.weight).toBe(50)
  })

  it('Backup enthält Geräte; ältere Backups lassen Geräte unverändert', async () => {
    const db = await freshDb()
    const m = await addCustomMachine('Presse', 'selectorized', db)
    await updateMachine(m.id, { weights: [40, 50] }, db)
    const backup = await exportBackup(db)
    expect((backup.data.machines as unknown[]).length).toBe(1)

    await db.machines.clear()
    await restoreBackup(parseBackup(JSON.stringify(backup)), db)
    expect((await db.machines.toArray())[0]!.weights).toEqual([40, 50])

    const old = JSON.parse(JSON.stringify(backup)) as { data: { machines?: unknown } }
    delete old.data.machines
    await restoreBackup(parseBackup(JSON.stringify(old)), db)
    expect(await db.machines.count()).toBe(1)
  })
})

describe('Sterne in der Übungsliste', () => {
  it('eigener Stern überschreibt die Empfehlung; Rücksetzen entfernt den Eintrag', async () => {
    const { isStarred, setStarred } = await import('./exercises')
    const { getSettings } = await import('./settings')
    const db = await freshDb()
    const rec = { id: 'a', isRecommended: true }
    const plain = { id: 'b', isRecommended: false }
    await setStarred(rec, false, db)
    await setStarred(plain, true, db)
    const o = (await getSettings(db)).starOverrides
    expect(o).toEqual({ a: false, b: true })
    expect(isStarred(rec, o)).toBe(false)
    expect(isStarred(plain, o)).toBe(true)
    await setStarred(rec, true, db)
    expect((await getSettings(db)).starOverrides).toEqual({ b: true })
    expect(isStarred(rec, undefined)).toBe(true)
  })
})

describe('Übungen einem Gerät zuweisen', () => {
  it('zuweisen, ersetzen, lösen; Sitzhöhe wird gespeichert', async () => {
    const { assignMachine } = await import('./machines')
    const db = await freshDb()
    const a = await addCustomMachine('A', 'selectorized', db)
    const b = await addCustomMachine('B', 'selectorized', db)
    await updateMachine(a.id, { seatHeight: 'Sitz 4' }, db)
    expect((await db.machines.get(a.id))!.seatHeight).toBe('Sitz 4')
    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'A', db)
    const pe = await addExerciseToDay(day.id, ex('chest_press_machine'), db)
    await assignMachine(pe.id, a.id, db)
    expect((await db.planExercises.get(pe.id))!.machineId).toBe(a.id)
    await assignMachine(pe.id, b.id, db)
    expect((await db.planExercises.get(pe.id))!.machineId).toBe(b.id)
    await assignMachine(pe.id, undefined, db)
    expect((await db.planExercises.get(pe.id))!.machineId).toBeUndefined()
  })
})

describe('Empfehlungen ausschalten', () => {
  it('ohne Empfehlungen gilt zuletzt: gleiches Gewicht und gleiche Wdh., keine Hinweise', async () => {
    const { plainSuggestion } = await import('./workouts')
    const { suggestNext } = await import('@/domain/progression')
    const p = { sets: 2, repMin: 8, repMax: 12, targetRir: 1, weightStep: 2.5 }
    const last = [{ weight: 50, reps: 12 }, { weight: 50, reps: 12 }]
    const s = suggestNext(last, [], p)
    expect(s.type).toBe('weight_up')
    expect(plainSuggestion(s, last, 2)).toEqual({ type: 'first', weight: 50, targetReps: [12, 12] })
    const first = suggestNext([], [], { ...p, startWeight: 20 })
    expect(plainSuggestion(first, [], 2)).toBe(first)
  })

  it('Einstellung gilt für Trainingsstart und Rückblick', async () => {
    const { setSetting } = await import('./settings')
    const db = await freshDb()
    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'A', db)
    await addExerciseToDay(day.id, ex('chest_press_machine'), db)
    await setSetting('showSuggestions', false, db)
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    expect(we!.suggestionType).toBeUndefined()
    expect(await nextSuggestions(w.id, db)).toEqual([])
  })
})

describe('Geräte teilen und warmup auf Stufen', () => {
  it('Import legt neue Geräte an, füllt nur leere Stufen und überschreibt nichts', async () => {
    const { buildMachinesFile, parseMachinesFile } = await import('@/domain/machineShare')
    const { importMachines } = await import('./machines')
    const dbA = await freshDb()
    const a = await addCustomMachine('Presse', 'selectorized', dbA)
    await updateMachine(a.id, { weights: [40, 50, 60], seatHeight: 'Sitz 4' }, dbA)
    const b = await addCustomMachine('Rudern', 'selectorized', dbA)
    await updateMachine(b.id, { weights: [10, 20] }, dbA)
    const text = JSON.stringify(buildMachinesFile(await dbA.machines.toArray()))
    expect(text).not.toContain('Sitz 4')

    const dbB = await freshDb()
    const mine = await addCustomMachine('presse', 'selectorized', dbB)
    const own = await addCustomMachine('Rudern', 'selectorized', dbB)
    await updateMachine(own.id, { weights: [5, 15] }, dbB)
    const res = await importMachines(parseMachinesFile(text), dbB)
    expect(res).toEqual({ added: 0, filled: 1, kept: 1 })
    expect((await dbB.machines.get(mine.id))!.weights).toEqual([40, 50, 60])
    expect((await dbB.machines.get(own.id))!.weights).toEqual([5, 15])
    expect(() => parseMachinesFile('{"format":"x"}')).toThrow()
  })

  it('Aufwärmgewichte rasten auf Gerätestufen', async () => {
    const { warmupTargets } = await import('@/domain/load')
    expect(warmupTargets(2, 70, 'weight', 2.5, [10, 20, 30, 40, 50, 60, 70]).map((t) => t.weight)).toEqual([30, 60])
    expect(warmupTargets(1, 60, 'weight', 2.5, [10, 20, 30, 40, 50, 60]).map((t) => t.weight)).toEqual([50])
    expect(warmupTargets(1, 60, 'weight', 2.5).map((t) => t.weight)).toEqual([47.5])
  })
})

describe('Zertifizierte Geräte und Eigengewicht', () => {
  it('Katalog-Geräte mit „certified“ bringen geprüfte Stufen mit, andere bleiben leer', async () => {
    const db = await freshDb()
    const cert = BUNDLED_CATALOG.machines.find((m) => m.key === 'hs_select_prone_leg_curl')!
    expect(cert.certified).toBe(true)
    const m = await addCatalogMachine(cert, db)
    expect(m.certified).toBe(true)
    expect(m.weights[0]).toBe(5)
    expect(m.weights).toHaveLength(15)
    expect(m.addOns).toEqual([2.5, 2.5])
    const open = await addCatalogMachine(BUNDLED_CATALOG.machines.find((c) => !c.certified)!, db)
    expect(open.certified).toBeUndefined()
    expect(open.weights).toEqual([])
    // Stufen ändern → nicht mehr zertifiziert; Eigengewicht ändert nichts daran
    await updateMachine(m.id, { baseWeight: 5 }, db)
    expect((await db.machines.get(m.id))?.certified).toBe(true)
    await updateMachine(m.id, { weights: [5, 10, 15] }, db)
    expect((await db.machines.get(m.id))?.certified).toBeFalsy()
  })

  it('Eigengewicht des Geräts zählt weder bei Aufwärmsätzen noch beim Volumen mit', async () => {
    const db = await freshDb()
    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'T', db)
    await addExerciseToDay(day.id, (await db.exercises.where('key').equals(ex('leg_press').key).first())!, db)
    const [pe] = await getDayExercises(day.id, db)
    const machine = await addCustomMachine('Beinpresse', 'plate_loaded', db)
    await updateMachine(machine.id, { baseWeight: 50 }, db)
    await db.planExercises.update(pe!.id, { machineId: machine.id, sets: 1, warmupSets: 1, startWeight: 100 })
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    const [warmup, set] = await getExerciseSets(we!.id, db)
    // 80 % von 100 kg – mit 50 kg Schlitten wären es 70 kg gewesen
    expect([warmup!.setType, warmup!.targetWeight]).toEqual(['warmup', 80])
    await completeSet(set!.id, { weight: 100, reps: 10 }, db)
    await finishWorkout(w.id, db)
    const [s] = await workoutSummaries(db)
    expect(s!.volume).toBe(1000)
  })
})

describe('Scheiben-Geräte im Katalog', () => {
  it('Beinpresse (53 kg) und Hack Squat (50 kg) bringen ihr Eigengewicht mit', async () => {
    const db = await freshDb()
    const press = await addCatalogMachine(BUNDLED_CATALOG.machines.find((m) => m.key === 'hs_pl_linear_leg_press')!, db)
    const hack = await addCatalogMachine(BUNDLED_CATALOG.machines.find((m) => m.key === 'hs_pl_hack_squat')!, db)
    expect([press.baseWeight, press.certified, press.weights.length, press.weights.at(-1)]).toEqual([53, true, 20, 400])
    expect([hack.baseWeight, hack.name, hack.certified, hack.weights.length, hack.weights.at(-1)]).toEqual([50, 'Hack Squat', true, 10, 200])
  })
})

describe('Plate-Loaded-Stufen 400 kg', () => {
  it('Bench Press und Rows bis 400 kg, Multipresse bis 300 kg (10/20er-Stufen, zertifiziert)', () => {
    const get = (k: string) => BUNDLED_CATALOG.machines.find((m) => m.key === k)!
    expect([get('hs_pl_iso_bench_press').weights?.length, get('hs_pl_iso_bench_press').weights?.[0]]).toEqual([40, 10])
    for (const k of ['hs_pl_iso_row', 'hs_pl_iso_low_row']) expect([get(k).weights?.length, get(k).weights?.[0], get(k).weights?.at(-1), get(k).certified]).toEqual([20, 20, 400, true])
    // Multipresse laut Aufkleber: 6 × 25 kg je Seite = 300 kg, Stange 9 kg
    expect([get('multipresse').weights?.at(-1), get('multipresse').baseWeight]).toEqual([300, 9])
  })
})

describe('„Fürs nächste Mal“ mit Gerät', () => {
  it('zeigt dieselbe Gerätestufe wie der nächste Trainingsstart', async () => {
    const db = await freshDb()
    const plan = await createPlan('P', db)
    const day = await addDay(plan.id, 'T', db)
    await addExerciseToDay(day.id, (await db.exercises.where('key').equals('lat_pulldown').first())!, db)
    const [pe] = await getDayExercises(day.id, db)
    const m = await addCustomMachine('Latzug', 'selectorized', db)
    await updateMachine(m.id, { weights: [50, 60, 70, 80] }, db)
    await db.planExercises.update(pe!.id, { machineId: m.id, sets: 2, repMin: 8, repMax: 12 })
    const w = await startWorkout(day.id, db)
    const [we] = await db.workoutExercises.where('workoutId').equals(w.id).toArray()
    for (const s of (await getExerciseSets(we!.id, db)).filter((x) => x.setType === 'working')) await completeSet(s.id, { weight: 60, reps: 12 }, db)
    await finishWorkout(w.id, db)
    const [next] = await nextSuggestions(w.id, db)
    const [planned] = await planDaySuggestions(day.id, db)
    expect(next!.suggestion.weight).toBe(70)
    expect(planned!.suggestion.weight).toBe(70)
  })
})
