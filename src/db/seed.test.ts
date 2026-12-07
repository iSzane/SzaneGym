import { afterEach, describe, expect, it } from 'vitest'
import { SzaneGymDB } from './db'
import { ensureSeed } from './seed'
import { BUILTIN_EXERCISES, SEED_VERSION } from './seed/exercises'
import { getSettings } from './settings'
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
