import { afterEach, describe, expect, it } from 'vitest'
import { SzaneGymDB } from './db'
import { ensureSeed } from './seed'
import { BUILTIN_EXERCISES, SEED_VERSION } from './seed/exercises'
import { getSettings, setSetting } from './settings'
import { loadKind } from '@/domain/load'
import { newId } from '@/lib/id'

let db: SzaneGymDB | undefined

afterEach(async () => {
  await db?.delete()
  db = undefined
})

describe('Übungs-Seed', () => {
  it('hat eindeutige Schlüssel und sinnvolle Daten', () => {
    const keys = BUILTIN_EXERCISES.map((e) => e.key)
    expect(new Set(keys).size).toBe(keys.length)
    expect(BUILTIN_EXERCISES.length).toBeGreaterThanOrEqual(50)
    for (const e of BUILTIN_EXERCISES) {
      expect(e.key).toMatch(/^[a-z0-9_]+$/)
      expect(e.secondaryMuscles).not.toContain(e.primaryMuscle)
    }
  })

  it('legt alle eingebauten Übungen an und merkt sich die Version', async () => {
    db = new SzaneGymDB(`test-${newId()}`)
    await ensureSeed(db)
    expect(await db.exercises.count()).toBe(BUILTIN_EXERCISES.length)
    expect((await getSettings(db)).seedVersion).toBe(SEED_VERSION)
  })

  it('ist wiederholbar und lässt eigene Übungen in Ruhe', async () => {
    db = new SzaneGymDB(`test-${newId()}`)
    await ensureSeed(db)
    await db.exercises.add({
      ...BUILTIN_EXERCISES[0]!,
      id: newId(),
      key: 'custom_test',
      name: 'Meine Übung',
      isCustom: true,
    })
    await ensureSeed(db)
    expect(await db.exercises.count()).toBe(BUILTIN_EXERCISES.length + 1)
    expect(await db.exercises.where('key').equals('custom_test').count()).toBe(1)
  })
})

describe('Importierte Übung kommt später in den Katalog', () => {
  const builtin = BUILTIN_EXERCISES.find((e) => e.equipment === 'barbell')!

  /** Stand einer älteren App: Katalog kennt die Übung noch nicht, sie wurde per Plan-Import als eigene angelegt */
  async function olderApp(over: Partial<typeof builtin> = {}) {
    db = new SzaneGymDB(`test-${newId()}`)
    await ensureSeed(db)
    await db.exercises.delete(builtin.id)
    await db.exercises.add({ ...builtin, id: 'own', isCustom: true, ...over })
    await db.planExercises.add({ id: 'pe', planDayId: 'd', exerciseId: 'own' } as never)
    await db.workoutExercises.add({ id: 'we', workoutId: 'w', exerciseId: 'own' } as never)
    await db.personalRecords.add({ id: 'pr', exerciseId: 'own', type: 'e1rm', value: 1 } as never)
    await setSetting('starOverrides', { own: true, other: false }, db)
    await setSetting('seedVersion', SEED_VERSION - 1, db)
    return db
  }

  it('App startet, Plan, Verlauf, Rekorde und Stern hängen an der eingebauten Übung', async () => {
    const d = await olderApp()
    await ensureSeed(d)
    expect(await d.exercises.where('key').equals(builtin.key).toArray()).toEqual([builtin])
    expect(await d.exercises.get('own')).toBeUndefined()
    expect((await d.planExercises.get('pe'))!.exerciseId).toBe(builtin.id)
    expect((await d.workoutExercises.get('we'))!.exerciseId).toBe(builtin.id)
    expect((await d.personalRecords.get('pr'))!.exerciseId).toBe(builtin.id)
    expect((await getSettings(d)).starOverrides).toEqual({ [builtin.id]: true, other: false })
  })

  it('wird sie anders erfasst (Sekunden statt Gewicht), bleibt sie als eigene Übung erhalten', async () => {
    const plank = BUILTIN_EXERCISES.find((e) => loadKind(e) === 'time')!
    const d = await olderApp({ ...plank, id: 'own', key: builtin.key, isCustom: true })
    await ensureSeed(d)
    const own = (await d.exercises.get('own'))!
    expect(own.key).not.toBe(builtin.key)
    expect((await d.workoutExercises.get('we'))!.exerciseId).toBe('own')
    expect(await d.exercises.get(builtin.id)).toBeDefined()
  })
})
