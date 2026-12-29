import type { SzaneGymDB } from './db'
import { db as defaultDb } from './db'
import type { Exercise } from './types'

/** Übungen, bei denen man etwas einstellt (Sitz, Bank, Rolle) – nur dort bietet das Training die Sitzhöhe an */
export const hasSeat = (exercise: Pick<Exercise, 'equipment'> | undefined): boolean => !!exercise && ['machine', 'cable', 'smith'].includes(exercise.equipment)

async function readAll(db: SzaneGymDB): Promise<Record<string, string>> {
  return ((await db.settings.get('seatHeights'))?.value as Record<string, string> | undefined) ?? {}
}

/** Sitzhöhe einer Übung ohne zugeordnetes Gerät (mit Gerät gilt `Machine.seatHeight`) */
export async function getSeatHeight(exerciseId: string, db: SzaneGymDB = defaultDb): Promise<string | undefined> {
  return (await readAll(db))[exerciseId]
}

/** Sitzhöhe einer Übung speichern; leer = löschen */
export async function setSeatHeight(exerciseId: string, value: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', db.settings, async () => {
    const { [exerciseId]: _old, ...rest } = await readAll(db)
    const seat = value.trim()
    await db.settings.put({ key: 'seatHeights', value: seat ? { ...rest, [exerciseId]: seat } : rest })
  })
}

/** Gerät ohne eigene Sitzhöhe zugeordnet: übernimmt die der Übung. Ein vorhandener Wert am Gerät bleibt. */
export async function adoptSeatHeight(exerciseId: string, machineId: string, db: SzaneGymDB = defaultDb): Promise<void> {
  await db.transaction('rw', [db.settings, db.machines], async () => {
    const seat = await getSeatHeight(exerciseId, db)
    const machine = await db.machines.get(machineId)
    if (seat && machine && !machine.seatHeight?.trim()) await db.machines.update(machineId, { seatHeight: seat, updatedAt: Date.now() })
  })
}
